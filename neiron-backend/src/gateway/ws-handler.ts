import type { WebSocket } from "@fastify/websocket";
import { validateApiKey, type ValidatedKey } from "../auth/api-key-validator.js";
import { trackUsage } from "../usage/tracker.js";
import { logger } from "../lib/logger.js";
import { prisma } from "../lib/prisma.js";
import type { ModelRouter } from "../providers/router.js";
import type { ChatMessage } from "../providers/types.js";

interface WsFrame {
  type: string;
  [key: string]: unknown;
}

export class GatewayWsHandler {
  private router: ModelRouter;

  constructor(router: ModelRouter) {
    this.router = router;
  }

  async handleConnection(socket: WebSocket): Promise<void> {
    let authenticated: ValidatedKey | null = null;
    let currentChatId: string | null = null;

    socket.on("message", async (raw: Buffer | string) => {
      let frame: WsFrame;
      try {
        frame = JSON.parse(raw.toString());
      } catch {
        socket.send(JSON.stringify({ type: "error", error: "Invalid JSON" }));
        return;
      }

      try {
        switch (frame.type) {
          case "connect": {
            const auth = frame.auth as any;
            if (!auth?.apiKey) {
              socket.send(
                JSON.stringify({ type: "hello-fail", error: "Missing apiKey in auth" }),
              );
              socket.close(4001);
              return;
            }

            authenticated = await validateApiKey(auth.apiKey);
            if (!authenticated) {
              socket.send(
                JSON.stringify({ type: "hello-fail", error: "Invalid or expired API key" }),
              );
              socket.close(4001);
              return;
            }

            const models = await this.router.listModels(authenticated.plan);

            socket.send(
              JSON.stringify({
                type: "hello-ok",
                version: "1.0.0",
                user: {
                  name: authenticated.userName,
                  email: authenticated.userEmail,
                  plan: authenticated.plan,
                },
                models,
                features: ["chat", "stream"],
              }),
            );

            logger.info(
              { userId: authenticated.userId, plan: authenticated.plan },
              "WS client connected",
            );
            break;
          }

          case "chat.send": {
            if (!authenticated) {
              socket.send(JSON.stringify({ type: "error", error: "Not authenticated" }));
              return;
            }

            const model = (frame.model as string) || "claude-sonnet-4-6";
            const content = frame.content as string;
            if (!content) {
              socket.send(JSON.stringify({ type: "error", error: "Empty message" }));
              return;
            }

            // Create a new chat if none active
            if (!currentChatId) {
              const chat = await prisma.chat.create({
                data: {
                  userId: authenticated.userId,
                  model,
                  title: content.slice(0, 100),
                },
              });
              currentChatId = chat.id;
              socket.send(JSON.stringify({ type: "chat.created", chatId: chat.id, title: chat.title }));
            }

            // Save user message to DB
            await prisma.chatMessage.create({
              data: {
                chatId: currentChatId,
                role: "user",
                content,
                model,
              },
            });

            // Load full history from DB for context
            const dbMessages = await prisma.chatMessage.findMany({
              where: { chatId: currentChatId },
              orderBy: { createdAt: "asc" },
            });
            const messages: ChatMessage[] = dbMessages.map((m) => ({
              role: m.role as "user" | "assistant",
              content: m.content,
            }));

            const startTime = Date.now();
            let fullContent = "";

            try {
              for await (const chunk of this.router.chatStream(
                { model, messages, stream: true },
                authenticated.plan,
              )) {
                const delta = chunk.choices[0]?.delta?.content;
                if (delta) {
                  fullContent += delta;
                  socket.send(
                    JSON.stringify({
                      type: "chat.stream",
                      content: delta,
                      model,
                    }),
                  );
                }
              }

              // Save assistant message to DB
              await prisma.chatMessage.create({
                data: {
                  chatId: currentChatId,
                  role: "assistant",
                  content: fullContent,
                  model,
                },
              });

              socket.send(
                JSON.stringify({
                  type: "chat.done",
                  model,
                  content: fullContent,
                  chatId: currentChatId,
                }),
              );

              // Track usage
              const promptTokens = messages
                .slice(0, -1)
                .reduce((sum, m) => sum + Math.ceil(m.content.length / 4), 0);
              const completionTokens = Math.ceil(fullContent.length / 4);

              trackUsage(
                authenticated.userId,
                authenticated.keyId,
                model,
                model.startsWith("claude-")
                  ? "anthropic"
                  : model.startsWith("local/")
                    ? "local"
                    : "openai",
                {
                  prompt_tokens: promptTokens,
                  completion_tokens: completionTokens,
                  total_tokens: promptTokens + completionTokens,
                },
                Date.now() - startTime,
              );
            } catch (err: any) {
              socket.send(
                JSON.stringify({
                  type: "chat.error",
                  error: err.message || "Provider error",
                }),
              );
            }
            break;
          }

          case "session.new": {
            if (!authenticated) {
              socket.send(JSON.stringify({ type: "error", error: "Not authenticated" }));
              return;
            }
            const model = (frame.model as string) || "claude-sonnet-4-6";
            const chat = await prisma.chat.create({
              data: {
                userId: authenticated.userId,
                model,
              },
            });
            currentChatId = chat.id;
            socket.send(JSON.stringify({ type: "session.created", key: chat.id, chatId: chat.id }));
            break;
          }

          case "session.load": {
            if (!authenticated) {
              socket.send(JSON.stringify({ type: "error", error: "Not authenticated" }));
              return;
            }
            const chatId = frame.chatId as string;
            if (!chatId) {
              socket.send(JSON.stringify({ type: "error", error: "Missing chatId" }));
              return;
            }
            const chat = await prisma.chat.findFirst({
              where: { id: chatId, userId: authenticated.userId },
              include: {
                messages: { orderBy: { createdAt: "asc" } },
              },
            });
            if (!chat) {
              socket.send(JSON.stringify({ type: "error", error: "Chat not found" }));
              return;
            }
            currentChatId = chat.id;
            socket.send(
              JSON.stringify({
                type: "session.loaded",
                chatId: chat.id,
                title: chat.title,
                model: chat.model,
                messages: chat.messages.map((m) => ({
                  role: m.role,
                  content: m.content,
                  createdAt: m.createdAt,
                })),
              }),
            );
            break;
          }

          case "chats.list": {
            if (!authenticated) {
              socket.send(JSON.stringify({ type: "error", error: "Not authenticated" }));
              return;
            }
            const chats = await prisma.chat.findMany({
              where: { userId: authenticated.userId },
              orderBy: { updatedAt: "desc" },
              take: 50,
              select: {
                id: true,
                title: true,
                model: true,
                updatedAt: true,
              },
            });
            socket.send(JSON.stringify({ type: "chats.response", chats }));
            break;
          }

          case "chat.delete": {
            if (!authenticated) {
              socket.send(JSON.stringify({ type: "error", error: "Not authenticated" }));
              return;
            }
            const delChatId = frame.chatId as string;
            if (!delChatId) {
              socket.send(JSON.stringify({ type: "error", error: "Missing chatId" }));
              return;
            }
            await prisma.chat.deleteMany({
              where: { id: delChatId, userId: authenticated.userId },
            });
            if (currentChatId === delChatId) {
              currentChatId = null;
            }
            socket.send(JSON.stringify({ type: "chat.deleted", chatId: delChatId }));
            break;
          }

          case "ping": {
            socket.send(JSON.stringify({ type: "pong" }));
            break;
          }

          case "models.list": {
            if (!authenticated) {
              socket.send(JSON.stringify({ type: "error", error: "Not authenticated" }));
              return;
            }
            const models = await this.router.listModels(authenticated.plan);
            socket.send(JSON.stringify({ type: "models.response", models }));
            break;
          }

          default:
            socket.send(
              JSON.stringify({ type: "error", error: `Unknown frame type: ${frame.type}` }),
            );
        }
      } catch (err: any) {
        logger.error({ err, frameType: frame.type }, "WS handler error");
        socket.send(JSON.stringify({ type: "error", error: err.message }));
      }
    });

    socket.on("close", () => {
      if (authenticated) {
        logger.info({ userId: authenticated.userId }, "WS client disconnected");
      }
    });
  }
}

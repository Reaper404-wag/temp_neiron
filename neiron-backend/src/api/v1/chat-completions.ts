import type { FastifyInstance, FastifyRequest, FastifyReply } from "fastify";
import { authMiddleware } from "../../auth/middleware.js";
import { trackUsage } from "../../usage/tracker.js";
import { logger } from "../../lib/logger.js";
import { AppError, ProviderError } from "../../lib/errors.js";
import type { ModelRouter } from "../../providers/router.js";
import type { ChatRequest } from "../../providers/types.js";

interface ChatCompletionsBody {
  model: string;
  messages: Array<{ role: string; content: string }>;
  stream?: boolean;
  temperature?: number;
  max_tokens?: number;
  top_p?: number;
}

export function registerChatCompletionsRoutes(
  app: FastifyInstance,
  router: ModelRouter,
): void {
  app.post<{ Body: ChatCompletionsBody }>(
    "/v1/chat/completions",
    { preHandler: authMiddleware },
    async (request: FastifyRequest<{ Body: ChatCompletionsBody }>, reply: FastifyReply) => {
      const key = request.apiKey!;
      const body = request.body;

      if (!body.model || !body.messages?.length) {
        return reply.code(400).send({ error: "model and messages are required" });
      }

      const chatRequest: ChatRequest = {
        model: body.model,
        messages: body.messages.map((m) => ({
          role: m.role as "system" | "user" | "assistant",
          content: m.content,
        })),
        stream: body.stream,
        temperature: body.temperature,
        max_tokens: body.max_tokens,
        top_p: body.top_p,
      };

      const startTime = Date.now();

      try {
        // Check model access before streaming setup to avoid double-write headers
        router.checkModelAccess(chatRequest.model, key.plan);

        if (body.stream) {
          // SSE streaming response
          reply.raw.writeHead(200, {
            "Content-Type": "text/event-stream",
            "Cache-Control": "no-cache",
            Connection: "keep-alive",
            "X-Accel-Buffering": "no",
          });

          let totalContent = "";

          for await (const chunk of router.chatStream(chatRequest, key.plan)) {
            const content = chunk.choices[0]?.delta?.content;
            if (content) totalContent += content;

            reply.raw.write(`data: ${JSON.stringify(chunk)}\n\n`);
          }

          reply.raw.write("data: [DONE]\n\n");
          reply.raw.end();

          // Track usage (estimate tokens for streaming)
          const estimatedPromptTokens = body.messages.reduce(
            (sum, m) => sum + Math.ceil(m.content.length / 4),
            0,
          );
          const estimatedCompletionTokens = Math.ceil(totalContent.length / 4);

          trackUsage(
            key.userId,
            key.keyId,
            body.model,
            body.model.startsWith("claude-")
              ? "anthropic"
              : body.model.startsWith("local/")
                ? "local"
                : "openai",
            {
              prompt_tokens: estimatedPromptTokens,
              completion_tokens: estimatedCompletionTokens,
              total_tokens: estimatedPromptTokens + estimatedCompletionTokens,
            },
            Date.now() - startTime,
          );

          return;
        }

        // Non-streaming response
        const response = await router.chat(chatRequest, key.plan);

        // Track usage
        trackUsage(
          key.userId,
          key.keyId,
          body.model,
          body.model.startsWith("claude-")
            ? "anthropic"
            : body.model.startsWith("local/")
              ? "local"
              : "openai",
          response.usage,
          Date.now() - startTime,
        );

        return response;
      } catch (err) {
        if (err instanceof ProviderError) {
          return reply.code(err.statusCode).send({
            error: err.message,
            code: err.code,
            provider: err.provider,
          });
        }
        if (err instanceof AppError) {
          return reply.code(err.statusCode).send({
            error: err.message,
            code: err.code,
          });
        }
        logger.error({ err }, "Unexpected error in chat completions");
        return reply.code(500).send({ error: "Internal server error" });
      }
    },
  );
}

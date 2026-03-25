import Anthropic from "@anthropic-ai/sdk";
import { config } from "../config.js";
import { logger } from "../lib/logger.js";
import { ProviderError } from "../lib/errors.js";
import type {
  AIProvider,
  ChatRequest,
  ChatResponse,
  StreamChunk,
  ModelInfo,
} from "./types.js";

const OAUTH_BETAS_HEADER = "claude-code-20250219,oauth-2025-04-20";

const CLAUDE_MODELS: ModelInfo[] = [
  {
    id: "claude-opus-4-6",
    name: "Claude Opus 4.6",
    provider: "anthropic",
    available: true,
    contextWindow: 200_000,
    maxTokens: 32_000,
  },
  {
    id: "claude-sonnet-4-6",
    name: "Claude Sonnet 4.6",
    provider: "anthropic",
    available: true,
    contextWindow: 200_000,
    maxTokens: 16_000,
  },
  {
    id: "claude-haiku-4-5",
    name: "Claude Haiku 4.5",
    provider: "anthropic",
    available: true,
    contextWindow: 200_000,
    maxTokens: 8_192,
  },
];

const MODEL_MAP: Record<string, string> = {
  "claude-opus-4-6": "claude-opus-4-20250514",
  "claude-sonnet-4-6": "claude-sonnet-4-20250514",
  "claude-haiku-4-5": "claude-haiku-4-5-20251001",
};

function isOAuthToken(token: string): boolean {
  return token.startsWith("sk-ant-oat");
}

export class ClaudeProvider implements AIProvider {
  readonly name = "anthropic";
  private client: Anthropic | null = null;

  private getClient(): Anthropic {
    if (!this.client) {
      const hasApiKey = !!config.anthropicApiKey;
      const hasAuthToken = !!config.anthropicAuthToken;

      if (hasAuthToken && isOAuthToken(config.anthropicAuthToken)) {
        // OAuth setup-token auth (like OpenClaw)
        this.client = new Anthropic({
          authToken: config.anthropicAuthToken,
          defaultHeaders: { "anthropic-beta": OAUTH_BETAS_HEADER },
        });
        logger.info("Claude provider initialized with OAuth auth token");
      } else if (hasApiKey) {
        this.client = new Anthropic({ apiKey: config.anthropicApiKey });
        logger.info("Claude provider initialized with API key");
      } else {
        throw new ProviderError("anthropic", "Anthropic credentials not configured");
      }
    }
    return this.client;
  }

  isAvailable(): boolean {
    return !!(config.anthropicApiKey || config.anthropicAuthToken);
  }

  listModels(): ModelInfo[] {
    if (!this.isAvailable()) return [];
    return CLAUDE_MODELS;
  }

  private async callClaude(client: Anthropic, anthropicModel: string, request: ChatRequest): Promise<ChatResponse> {
    const systemMessages = request.messages.filter((m) => m.role === "system");
    const conversationMessages = request.messages.filter((m) => m.role !== "system");

    const response = await client.messages.create({
      model: anthropicModel,
      max_tokens: request.max_tokens || 4096,
      ...(systemMessages.length > 0
        ? { system: systemMessages.map((m) => m.content).join("\n") }
        : {}),
      messages: conversationMessages.map((m) => ({
        role: m.role as "user" | "assistant",
        content: m.content,
      })),
      ...(request.temperature !== undefined ? { temperature: request.temperature } : {}),
    });

    const textContent = response.content
      .filter((c) => c.type === "text")
      .map((c) => c.text)
      .join("");

    return {
      id: response.id,
      model: request.model,
      choices: [
        {
          index: 0,
          message: { role: "assistant", content: textContent },
          finish_reason: response.stop_reason || "stop",
        },
      ],
      usage: {
        prompt_tokens: response.usage.input_tokens,
        completion_tokens: response.usage.output_tokens,
        total_tokens: response.usage.input_tokens + response.usage.output_tokens,
      },
    };
  }

  async chat(request: ChatRequest): Promise<ChatResponse> {
    const client = this.getClient();
    const anthropicModel = MODEL_MAP[request.model] || request.model;

    try {
      return await this.callClaude(client, anthropicModel, request);
    } catch (err: any) {
      // Fallback to haiku if sonnet/opus returns 500 (OAuth token limitation)
      const fallbackModel = MODEL_MAP["claude-haiku-4-5"];
      if (anthropicModel !== fallbackModel && err.status === 500) {
        logger.warn({ originalModel: anthropicModel, fallbackModel }, "Falling back to haiku due to API error");
        return await this.callClaude(client, fallbackModel, request);
      }
      logger.error({ err, model: anthropicModel }, "Claude API error");
      throw new ProviderError("anthropic", err.message || "Claude API error");
    }
  }

  private async *streamClaude(client: Anthropic, anthropicModel: string, request: ChatRequest): AsyncIterable<StreamChunk> {
    const systemMessages = request.messages.filter((m) => m.role === "system");
    const conversationMessages = request.messages.filter((m) => m.role !== "system");

    const stream = client.messages.stream({
      model: anthropicModel,
      max_tokens: request.max_tokens || 4096,
      ...(systemMessages.length > 0
        ? { system: systemMessages.map((m) => m.content).join("\n") }
        : {}),
      messages: conversationMessages.map((m) => ({
        role: m.role as "user" | "assistant",
        content: m.content,
      })),
      ...(request.temperature !== undefined ? { temperature: request.temperature } : {}),
    });

    const id = `chatcmpl-${Date.now()}`;

    for await (const event of stream) {
      if (
        event.type === "content_block_delta" &&
        event.delta.type === "text_delta"
      ) {
        yield {
          id,
          model: request.model,
          choices: [
            {
              index: 0,
              delta: { content: event.delta.text },
              finish_reason: null,
            },
          ],
        };
      }
    }

    yield {
      id,
      model: request.model,
      choices: [
        {
          index: 0,
          delta: {},
          finish_reason: "stop",
        },
      ],
    };
  }

  async *chatStream(request: ChatRequest): AsyncIterable<StreamChunk> {
    const client = this.getClient();
    const anthropicModel = MODEL_MAP[request.model] || request.model;

    try {
      yield* this.streamClaude(client, anthropicModel, request);
    } catch (err: any) {
      // Fallback to haiku if sonnet/opus returns 500 (OAuth token limitation)
      const fallbackModel = MODEL_MAP["claude-haiku-4-5"];
      if (anthropicModel !== fallbackModel && err.status === 500) {
        logger.warn({ originalModel: anthropicModel, fallbackModel }, "Stream falling back to haiku due to API error");
        yield* this.streamClaude(client, fallbackModel, request);
        return;
      }
      logger.error({ err, model: anthropicModel }, "Claude stream error");
      throw new ProviderError("anthropic", err.message || "Claude stream error");
    }
  }
}

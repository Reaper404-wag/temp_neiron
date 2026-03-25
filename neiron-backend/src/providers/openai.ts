import OpenAI from "openai";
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

const OPENAI_MODELS: ModelInfo[] = [
  // GPT-5 серия (флагманы)
  {
    id: "gpt-5.4",
    name: "GPT-5.4",
    provider: "openai",
    available: true,
    contextWindow: 1_000_000,
    maxTokens: 100_000,
  },
  {
    id: "gpt-5.4-pro",
    name: "GPT-5.4 Pro",
    provider: "openai",
    available: true,
    contextWindow: 1_000_000,
    maxTokens: 100_000,
  },
  {
    id: "gpt-5",
    name: "GPT-5",
    provider: "openai",
    available: true,
    contextWindow: 1_000_000,
    maxTokens: 100_000,
  },
  {
    id: "gpt-5-mini",
    name: "GPT-5 Mini",
    provider: "openai",
    available: true,
    contextWindow: 1_000_000,
    maxTokens: 32_768,
  },
  // GPT-4.1 серия
  {
    id: "gpt-4.1",
    name: "GPT-4.1",
    provider: "openai",
    available: true,
    contextWindow: 1_000_000,
    maxTokens: 32_768,
  },
  {
    id: "gpt-4.1-mini",
    name: "GPT-4.1 Mini",
    provider: "openai",
    available: true,
    contextWindow: 1_000_000,
    maxTokens: 32_768,
  },
  {
    id: "gpt-4.1-nano",
    name: "GPT-4.1 Nano",
    provider: "openai",
    available: true,
    contextWindow: 1_000_000,
    maxTokens: 32_768,
  },
  // GPT-4o серия (legacy)
  {
    id: "gpt-4o",
    name: "GPT-4o",
    provider: "openai",
    available: true,
    contextWindow: 128_000,
    maxTokens: 16_384,
  },
  {
    id: "gpt-4o-mini",
    name: "GPT-4o Mini",
    provider: "openai",
    available: true,
    contextWindow: 128_000,
    maxTokens: 16_384,
  },
  // Reasoning (o-серия)
  {
    id: "o3",
    name: "o3",
    provider: "openai",
    available: true,
    contextWindow: 200_000,
    maxTokens: 100_000,
  },
  {
    id: "o4-mini",
    name: "o4 Mini",
    provider: "openai",
    available: true,
    contextWindow: 200_000,
    maxTokens: 100_000,
  },
];

export class OpenAIProvider implements AIProvider {
  readonly name = "openai";
  private client: OpenAI | null = null;

  private getClient(): OpenAI {
    if (!this.client) {
      if (!config.openaiApiKey) {
        throw new ProviderError("openai", "OpenAI API key not configured");
      }
      this.client = new OpenAI({ apiKey: config.openaiApiKey });
    }
    return this.client;
  }

  isAvailable(): boolean {
    return !!config.openaiApiKey;
  }

  listModels(): ModelInfo[] {
    if (!this.isAvailable()) return [];
    return OPENAI_MODELS;
  }

  async chat(request: ChatRequest): Promise<ChatResponse> {
    const client = this.getClient();

    try {
      const response = await client.chat.completions.create({
        model: request.model,
        messages: request.messages,
        ...(request.temperature !== undefined ? { temperature: request.temperature } : {}),
        ...(request.max_tokens ? { max_tokens: request.max_tokens } : {}),
        ...(request.top_p !== undefined ? { top_p: request.top_p } : {}),
      });

      return {
        id: response.id,
        model: response.model,
        choices: response.choices.map((c, i) => ({
          index: i,
          message: {
            role: "assistant",
            content: c.message.content || "",
          },
          finish_reason: c.finish_reason || "stop",
        })),
        usage: {
          prompt_tokens: response.usage?.prompt_tokens || 0,
          completion_tokens: response.usage?.completion_tokens || 0,
          total_tokens: response.usage?.total_tokens || 0,
        },
      };
    } catch (err: any) {
      logger.error({ err, model: request.model }, "OpenAI API error");
      throw new ProviderError("openai", err.message || "OpenAI API error");
    }
  }

  async *chatStream(request: ChatRequest): AsyncIterable<StreamChunk> {
    const client = this.getClient();

    try {
      const stream = await client.chat.completions.create({
        model: request.model,
        messages: request.messages,
        stream: true,
        ...(request.temperature !== undefined ? { temperature: request.temperature } : {}),
        ...(request.max_tokens ? { max_tokens: request.max_tokens } : {}),
      });

      for await (const chunk of stream) {
        yield {
          id: chunk.id,
          model: chunk.model,
          choices: chunk.choices.map((c) => ({
            index: c.index,
            delta: {
              role: c.delta.role,
              content: c.delta.content ?? undefined,
            },
            finish_reason: c.finish_reason ?? null,
          })),
        };
      }
    } catch (err: any) {
      logger.error({ err, model: request.model }, "OpenAI stream error");
      throw new ProviderError("openai", err.message || "OpenAI stream error");
    }
  }
}

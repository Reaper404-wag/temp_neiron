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

interface OllamaModel {
  name: string;
  size: number;
  details?: { parameter_size?: string; family?: string };
}

export class OllamaProvider implements AIProvider {
  readonly name = "local";
  private cachedModels: ModelInfo[] | null = null;
  private cacheTime = 0;

  private get baseUrl(): string {
    return config.ollamaBaseUrl;
  }

  isAvailable(): boolean {
    return !!this.baseUrl;
  }

  listModels(): ModelInfo[] {
    return this.cachedModels || [];
  }

  async refreshModels(): Promise<ModelInfo[]> {
    // Cache for 60 seconds
    if (this.cachedModels && Date.now() - this.cacheTime < 60_000) {
      return this.cachedModels;
    }

    try {
      const res = await fetch(`${this.baseUrl}/api/tags`);
      if (!res.ok) {
        logger.warn("Ollama not reachable");
        this.cachedModels = [];
        return [];
      }

      const data = (await res.json()) as { models: OllamaModel[] };
      this.cachedModels = data.models.map((m) => ({
        id: `local/${m.name}`,
        name: m.name,
        provider: "local",
        available: true,
        contextWindow: 8192,
        maxTokens: 4096,
      }));
      this.cacheTime = Date.now();
      return this.cachedModels;
    } catch {
      logger.warn("Failed to connect to Ollama");
      this.cachedModels = [];
      return [];
    }
  }

  private getOllamaModelName(modelId: string): string {
    // "local/llama3:70b" → "llama3:70b"
    return modelId.startsWith("local/") ? modelId.slice(6) : modelId;
  }

  async chat(request: ChatRequest): Promise<ChatResponse> {
    const model = this.getOllamaModelName(request.model);

    try {
      const res = await fetch(`${this.baseUrl}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          messages: request.messages,
          stream: false,
          options: {
            ...(request.temperature !== undefined ? { temperature: request.temperature } : {}),
            ...(request.max_tokens ? { num_predict: request.max_tokens } : {}),
          },
        }),
      });

      if (!res.ok) {
        const text = await res.text();
        throw new ProviderError("local", `Ollama error: ${text}`, res.status);
      }

      const data = (await res.json()) as any;

      return {
        id: `ollama-${Date.now()}`,
        model: request.model,
        choices: [
          {
            index: 0,
            message: {
              role: "assistant",
              content: data.message?.content || "",
            },
            finish_reason: "stop",
          },
        ],
        usage: {
          prompt_tokens: data.prompt_eval_count || 0,
          completion_tokens: data.eval_count || 0,
          total_tokens: (data.prompt_eval_count || 0) + (data.eval_count || 0),
        },
      };
    } catch (err: any) {
      if (err instanceof ProviderError) throw err;
      logger.error({ err, model }, "Ollama error");
      throw new ProviderError("local", err.message || "Ollama error");
    }
  }

  async *chatStream(request: ChatRequest): AsyncIterable<StreamChunk> {
    const model = this.getOllamaModelName(request.model);
    const id = `ollama-${Date.now()}`;

    try {
      const res = await fetch(`${this.baseUrl}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          messages: request.messages,
          stream: true,
          options: {
            ...(request.temperature !== undefined ? { temperature: request.temperature } : {}),
            ...(request.max_tokens ? { num_predict: request.max_tokens } : {}),
          },
        }),
      });

      if (!res.ok || !res.body) {
        throw new ProviderError("local", "Ollama stream failed");
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (!line.trim()) continue;
          try {
            const data = JSON.parse(line);
            if (data.message?.content) {
              yield {
                id,
                model: request.model,
                choices: [
                  {
                    index: 0,
                    delta: { content: data.message.content },
                    finish_reason: data.done ? "stop" : null,
                  },
                ],
              };
            }
          } catch {
            // skip malformed lines
          }
        }
      }

      // Final chunk
      yield {
        id,
        model: request.model,
        choices: [{ index: 0, delta: {}, finish_reason: "stop" }],
      };
    } catch (err: any) {
      if (err instanceof ProviderError) throw err;
      logger.error({ err, model }, "Ollama stream error");
      throw new ProviderError("local", err.message || "Ollama stream error");
    }
  }
}

import { ClaudeProvider } from "./claude.js";
import { OpenAIProvider } from "./openai.js";
import { OllamaProvider } from "./ollama.js";
import { ProviderError } from "../lib/errors.js";
import { logger } from "../lib/logger.js";
import type {
  AIProvider,
  ChatRequest,
  ChatResponse,
  StreamChunk,
  ModelInfo,
} from "./types.js";

// Models restricted by plan
const PLAN_MODEL_ACCESS: Record<string, string[]> = {
  standard: [
    // Claude
    "claude-opus-4-6",
    "claude-sonnet-4-6",
    "claude-haiku-4-5",
    // OpenAI GPT-5
    "gpt-5-mini",
    // OpenAI GPT-4.1
    "gpt-4.1-mini",
    "gpt-4.1-nano",
    // OpenAI legacy
    "gpt-4o-mini",
    // Reasoning
    "o4-mini",
    // All local/* models are allowed for everyone
  ],
  business: [
    // Claude
    "claude-opus-4-6",
    "claude-sonnet-4-6",
    "claude-haiku-4-5",
    // OpenAI GPT-5
    "gpt-5.4",
    "gpt-5.4-pro",
    "gpt-5",
    "gpt-5-mini",
    // OpenAI GPT-4.1
    "gpt-4.1",
    "gpt-4.1-mini",
    "gpt-4.1-nano",
    // OpenAI legacy
    "gpt-4o",
    "gpt-4o-mini",
    // Reasoning
    "o3",
    "o4-mini",
  ],
};

export class ModelRouter {
  private claude: ClaudeProvider;
  private openai: OpenAIProvider;
  private ollama: OllamaProvider;

  constructor() {
    this.claude = new ClaudeProvider();
    this.openai = new OpenAIProvider();
    this.ollama = new OllamaProvider();
  }

  private resolveProvider(model: string): AIProvider {
    if (model.startsWith("claude-")) return this.claude;
    if (model.startsWith("gpt-") || model.startsWith("o3") || model.startsWith("o4") || model === "o3" || model === "o4-mini") return this.openai;
    if (model.startsWith("local/")) return this.ollama;
    throw new ProviderError("unknown", `Unknown model: ${model}`, 400);
  }

  /** Normalize dated model IDs to base names (e.g. claude-sonnet-4-20250514 -> claude-sonnet-4-6) */
  private normalizeModelName(model: string): string {
    // Claude dated model IDs
    const claudeMap: Record<string, string> = {
      "claude-opus-4-20250514": "claude-opus-4-6",
      "claude-sonnet-4-20250514": "claude-sonnet-4-6",
      "claude-haiku-4-20250414": "claude-haiku-4-5",
      // Add more as needed
    };
    return claudeMap[model] || model;
  }

  checkModelAccess(model: string, plan: string): void {
    // Local models are always allowed
    if (model.startsWith("local/")) return;

    const normalized = this.normalizeModelName(model);
    const allowed = PLAN_MODEL_ACCESS[plan];
    if (!allowed) {
      throw new ProviderError("access", `Unknown plan: ${plan}`, 403);
    }

    if (!allowed.includes(normalized) && !allowed.includes(model)) {
      throw new ProviderError(
        "access",
        `Модель ${model} недоступна для тарифа "${plan}". Перейдите на тариф Business.`,
        403,
      );
    }
  }

  async chat(request: ChatRequest, plan: string): Promise<ChatResponse> {
    this.checkModelAccess(request.model, plan);
    const provider = this.resolveProvider(request.model);

    if (!provider.isAvailable()) {
      throw new ProviderError(provider.name, `Provider ${provider.name} is not configured`);
    }

    logger.info({ model: request.model, provider: provider.name }, "Routing chat request");
    return provider.chat(request);
  }

  async *chatStream(
    request: ChatRequest,
    plan: string,
  ): AsyncIterable<StreamChunk> {
    this.checkModelAccess(request.model, plan);
    const provider = this.resolveProvider(request.model);

    if (!provider.isAvailable()) {
      throw new ProviderError(provider.name, `Provider ${provider.name} is not configured`);
    }

    logger.info({ model: request.model, provider: provider.name }, "Routing stream request");
    yield* provider.chatStream(request);
  }

  async listModels(plan: string): Promise<ModelInfo[]> {
    // Refresh Ollama models in background
    await this.ollama.refreshModels();

    const all = [
      ...this.claude.listModels(),
      ...this.openai.listModels(),
      ...this.ollama.listModels(),
    ];

    const allowed = PLAN_MODEL_ACCESS[plan] || PLAN_MODEL_ACCESS["standard"];

    return all.map((m) => ({
      ...m,
      available: m.provider === "local" ? m.available : allowed.includes(m.id),
    }));
  }
}

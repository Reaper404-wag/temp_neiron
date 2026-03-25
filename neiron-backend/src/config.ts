import "dotenv/config";

export const config = {
  port: parseInt(process.env.PORT || "3100", 10),
  host: process.env.HOST || "0.0.0.0",
  nodeEnv: process.env.NODE_ENV || "development",

  databaseUrl: process.env.DATABASE_URL!,

  anthropicApiKey: process.env.ANTHROPIC_API_KEY || "",
  anthropicAuthToken: process.env.ANTHROPIC_AUTH_TOKEN || "",
  openaiApiKey: process.env.OPENAI_API_KEY || "",

  ollamaBaseUrl: process.env.OLLAMA_BASE_URL || "http://localhost:11434",

  corsOrigins: (process.env.CORS_ORIGINS || "http://localhost:4322").split(","),
  encryptionKey: process.env.ENCRYPTION_KEY || "",

  logLevel: process.env.LOG_LEVEL || "info",

  // Storage providers
  yandexDiskClientId: process.env.YANDEX_DISK_CLIENT_ID || "",
  yandexDiskClientSecret: process.env.YANDEX_DISK_CLIENT_SECRET || "",
  yandexDiskRedirectUri: process.env.YANDEX_DISK_REDIRECT_URI || "https://api.neiron.net/v1/storage/callback",

  googleDriveClientId: process.env.GOOGLE_DRIVE_CLIENT_ID || "",
  googleDriveClientSecret: process.env.GOOGLE_DRIVE_CLIENT_SECRET || "",
  googleDriveRedirectUri: process.env.GOOGLE_DRIVE_REDIRECT_URI || "https://api.neiron.net/v1/storage/callback",

  // Rate limit defaults (per-key overrides from DB)
  defaultRateLimitMax: 100,
  defaultRateLimitWindow: 60_000, // 1 minute

  // API key validation cache TTL (ms)
  apiKeyCacheTtl: 5 * 60_000, // 5 minutes
} as const;

// Validate required env vars
if (!config.databaseUrl) {
  throw new Error("DATABASE_URL is required");
}

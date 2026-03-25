import type { FastifyInstance, FastifyRequest, FastifyReply } from "fastify";
import { authMiddleware } from "../auth/middleware.js";
import { storageManager } from "./manager.js";
import type { StorageProvider } from "./types.js";
import { logger } from "../lib/logger.js";

const VALID_PROVIDERS: StorageProvider[] = ["yandex-disk", "google-drive"];

function isValidProvider(p: string): p is StorageProvider {
  return VALID_PROVIDERS.includes(p as StorageProvider);
}

export function registerStorageRoutes(app: FastifyInstance): void {
  // List user's storage links
  app.get("/v1/storage/links", { preHandler: authMiddleware }, async (request: FastifyRequest) => {
    const key = request.apiKey!;
    const links = await storageManager.listLinks(key.userId);
    return {
      ok: true,
      links: links.map((l) => ({
        provider: l.provider,
        syncEnabled: l.syncEnabled,
        rootFolder: l.rootFolder,
        lastSync: l.lastSync,
        connected: true,
      })),
    };
  });

  // Start OAuth flow — returns redirect URL
  app.post("/v1/storage/connect/:provider", { preHandler: authMiddleware }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { provider } = request.params as { provider: string };
    if (!isValidProvider(provider)) {
      return reply.code(400).send({ error: `Invalid provider: ${provider}` });
    }

    const key = request.apiKey!;
    const url = storageManager.getAuthUrl(key.userId, provider);
    return { ok: true, url };
  });

  // OAuth callback (redirected from provider)
  app.get("/v1/storage/callback", async (request: FastifyRequest, reply: FastifyReply) => {
    const { state, code, error } = request.query as { state?: string; code?: string; error?: string };

    if (error) {
      return reply.code(400).send({ error: `OAuth error: ${error}` });
    }

    if (!state || !code) {
      return reply.code(400).send({ error: "Missing state or code" });
    }

    try {
      const link = await storageManager.handleOAuthCallback(state, code);
      // Redirect to dashboard with success
      return reply.redirect(`https://neiron.net/dashboard?storage=${link.provider}&connected=1`);
    } catch (err: any) {
      logger.error({ err }, "Storage OAuth callback failed");
      return reply.redirect(`https://neiron.net/dashboard?storage_error=${encodeURIComponent(err.message)}`);
    }
  });

  // Disconnect storage
  app.delete("/v1/storage/:provider", { preHandler: authMiddleware }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { provider } = request.params as { provider: string };
    if (!isValidProvider(provider)) {
      return reply.code(400).send({ error: `Invalid provider: ${provider}` });
    }

    const key = request.apiKey!;
    await storageManager.removeLink(key.userId, provider);
    return { ok: true };
  });

  // List files
  app.get("/v1/storage/:provider/files", { preHandler: authMiddleware }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { provider } = request.params as { provider: string };
    const { path } = request.query as { path?: string };

    if (!isValidProvider(provider)) {
      return reply.code(400).send({ error: `Invalid provider: ${provider}` });
    }

    const key = request.apiKey!;
    try {
      const files = await storageManager.listFiles(key.userId, provider, path || "");
      return { ok: true, files };
    } catch (err: any) {
      return reply.code(400).send({ error: err.message });
    }
  });

  // Get quota
  app.get("/v1/storage/:provider/quota", { preHandler: authMiddleware }, async (request: FastifyRequest, reply: FastifyReply) => {
    const { provider } = request.params as { provider: string };

    if (!isValidProvider(provider)) {
      return reply.code(400).send({ error: `Invalid provider: ${provider}` });
    }

    const key = request.apiKey!;
    try {
      const quota = await storageManager.getQuota(key.userId, provider);
      return { ok: true, quota };
    } catch (err: any) {
      return reply.code(400).send({ error: err.message });
    }
  });

  // Internal routes for panel (no API key auth)
  app.get("/internal/storage-links/:userId", async (request: FastifyRequest) => {
    const { userId } = request.params as { userId: string };
    const links = await storageManager.listLinks(userId);
    return {
      ok: true,
      links: links.map((l) => ({
        provider: l.provider,
        syncEnabled: l.syncEnabled,
        rootFolder: l.rootFolder,
        lastSync: l.lastSync,
        connected: true,
      })),
    };
  });

  app.post("/internal/storage-connect/:userId/:provider", async (request: FastifyRequest, reply: FastifyReply) => {
    const { userId, provider } = request.params as { userId: string; provider: string };
    if (!isValidProvider(provider)) {
      return reply.code(400).send({ error: `Invalid provider: ${provider}` });
    }
    const url = storageManager.getAuthUrl(userId, provider);
    return { ok: true, url };
  });

  app.post("/internal/storage-disconnect/:userId/:provider", async (request: FastifyRequest, reply: FastifyReply) => {
    const { userId, provider } = request.params as { userId: string; provider: string };
    if (!isValidProvider(provider)) {
      return reply.code(400).send({ error: `Invalid provider: ${provider}` });
    }
    await storageManager.removeLink(userId, provider as StorageProvider);
    return { ok: true };
  });

  logger.info("Storage routes registered");
}

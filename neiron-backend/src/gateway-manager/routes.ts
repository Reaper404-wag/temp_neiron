import type { FastifyInstance, FastifyRequest, FastifyReply } from "fastify";
import { authMiddleware } from "../auth/middleware.js";
import { gatewayManager } from "./index.js";
import { logger } from "../lib/logger.js";

export function registerGatewayRoutes(app: FastifyInstance): void {
  // Provision a new gateway for the authenticated user
  app.post("/v1/gateway/provision", { preHandler: authMiddleware }, async (request: FastifyRequest, reply: FastifyReply) => {
    const key = request.apiKey!;
    try {
      const info = await gatewayManager.provision(key.userId);
      return { ok: true, gateway: info };
    } catch (err: any) {
      logger.error({ err, userId: key.userId }, "Gateway provision error");
      return reply.code(400).send({ error: err.message });
    }
  });

  // Start the user's gateway
  app.post("/v1/gateway/start", { preHandler: authMiddleware }, async (request: FastifyRequest, reply: FastifyReply) => {
    const key = request.apiKey!;
    try {
      const info = await gatewayManager.start(key.userId);
      return { ok: true, gateway: info };
    } catch (err: any) {
      logger.error({ err, userId: key.userId }, "Gateway start error");
      return reply.code(400).send({ error: err.message });
    }
  });

  // Stop the user's gateway
  app.post("/v1/gateway/stop", { preHandler: authMiddleware }, async (request: FastifyRequest, reply: FastifyReply) => {
    const key = request.apiKey!;
    try {
      await gatewayManager.stop(key.userId);
      return { ok: true };
    } catch (err: any) {
      logger.error({ err, userId: key.userId }, "Gateway stop error");
      return reply.code(400).send({ error: err.message });
    }
  });

  // Destroy the user's gateway
  app.delete("/v1/gateway", { preHandler: authMiddleware }, async (request: FastifyRequest, reply: FastifyReply) => {
    const key = request.apiKey!;
    try {
      await gatewayManager.destroy(key.userId);
      return { ok: true };
    } catch (err: any) {
      logger.error({ err, userId: key.userId }, "Gateway destroy error");
      return reply.code(400).send({ error: err.message });
    }
  });

  // Get user's gateway status
  app.get("/v1/gateway/status", { preHandler: authMiddleware }, async (request: FastifyRequest, reply: FastifyReply) => {
    const key = request.apiKey!;
    const status = await gatewayManager.status(key.userId);
    if (!status) {
      return { ok: true, gateway: null };
    }
    return { ok: true, gateway: status };
  });

  // Nginx auth_request endpoint: validates user and returns gateway port
  app.get("/internal/auth-gateway", async (request: FastifyRequest, reply: FastifyReply) => {
    const originalUri = request.headers["x-original-uri"] as string;
    if (!originalUri) {
      return reply.code(401).send();
    }

    // Extract user_id from /gw/{user_id}/...
    const match = originalUri.match(/^\/gw\/([a-zA-Z0-9_-]+)\//);
    if (!match) {
      return reply.code(400).send();
    }
    const requestedUserId = match[1];

    // Auth via Bearer token or cookie
    const authHeader = request.headers.authorization;
    if (!authHeader?.startsWith("Bearer ")) {
      return reply.code(401).send();
    }

    const { validateApiKey } = await import("../auth/api-key-validator.js");
    const rawKey = authHeader.slice(7);
    const validated = await validateApiKey(rawKey);

    if (!validated || validated.userId !== requestedUserId) {
      return reply.code(403).send();
    }

    // Get gateway port
    const status = await gatewayManager.status(requestedUserId);
    if (!status || status.status !== "running") {
      return reply.code(503).send();
    }

    reply.header("X-Gateway-Port", String(status.gatewayPort));
    return reply.code(200).send();
  });

  // Admin: list all gateways
  app.get("/internal/gateways", async (_request: FastifyRequest, _reply: FastifyReply) => {
    const gateways = await gatewayManager.listAll();
    return { ok: true, gateways };
  });

// Internal routes for panel (no API key auth, called from neiron-net server-side)
  app.get("/internal/gateway-status/:userId", async (request: FastifyRequest, reply: FastifyReply) => {
    const { userId } = request.params as { userId: string };
    const status = await gatewayManager.status(userId);
    return { ok: true, gateway: status };
  });

  app.post("/internal/gateway-action/:userId/:action", async (request: FastifyRequest, reply: FastifyReply) => {
    const { userId, action } = request.params as { userId: string; action: string };
    try {
      switch (action) {
        case "provision": {
          const info = await gatewayManager.provision(userId);
          return { ok: true, gateway: info };
        }
        case "start": {
          const info = await gatewayManager.start(userId);
          return { ok: true, gateway: info };
        }
        case "stop": {
          await gatewayManager.stop(userId);
          return { ok: true };
        }
        case "destroy": {
          await gatewayManager.destroy(userId);
          return { ok: true };
        }
        default:
          return reply.code(400).send({ error: "Unknown action" });
      }
    } catch (err: any) {
      logger.error({ err, userId, action }, "Internal gateway action error");
      return reply.code(400).send({ error: err.message });
    }
  });
}

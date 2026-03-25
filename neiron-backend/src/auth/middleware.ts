import type { FastifyRequest, FastifyReply } from "fastify";
import { validateApiKey, type ValidatedKey } from "./api-key-validator.js";

declare module "fastify" {
  interface FastifyRequest {
    apiKey?: ValidatedKey;
  }
}

export async function authMiddleware(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const authHeader = request.headers.authorization;
  if (!authHeader?.startsWith("Bearer ")) {
    reply.code(401).send({ error: "Missing or invalid Authorization header" });
    return;
  }

  const rawKey = authHeader.slice(7);
  const validated = await validateApiKey(rawKey);

  if (!validated) {
    reply.code(401).send({ error: "Invalid or expired API key" });
    return;
  }

  request.apiKey = validated;
}

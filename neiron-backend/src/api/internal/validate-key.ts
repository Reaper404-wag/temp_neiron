import type { FastifyInstance } from "fastify";
import { validateApiKey } from "../../auth/api-key-validator.js";

export function registerValidateKeyRoutes(app: FastifyInstance): void {
  app.post<{ Body: { apiKey: string } }>(
    "/internal/validate-key",
    async (request, reply) => {
      const { apiKey } = request.body || {};

      if (!apiKey) {
        return reply.code(400).send({ ok: false, error: "apiKey is required" });
      }

      const validated = await validateApiKey(apiKey);
      if (!validated) {
        return reply.code(401).send({ ok: false, error: "Invalid or expired API key" });
      }

      return {
        ok: true,
        userId: validated.userId,
        userName: validated.userName,
        plan: validated.plan,
        rateLimitMax: validated.rateLimitMax,
        remaining: validated.remaining,
      };
    },
  );
}

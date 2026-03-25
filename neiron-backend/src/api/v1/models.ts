import type { FastifyInstance } from "fastify";
import { authMiddleware } from "../../auth/middleware.js";
import type { ModelRouter } from "../../providers/router.js";

export function registerModelsRoutes(app: FastifyInstance, router: ModelRouter): void {
  app.get("/v1/models", { preHandler: authMiddleware }, async (request) => {
    const models = await router.listModels(request.apiKey!.plan);
    return { models };
  });
}

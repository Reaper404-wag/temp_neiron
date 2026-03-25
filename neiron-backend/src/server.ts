import Fastify from "fastify";
import cors from "@fastify/cors";
import websocket from "@fastify/websocket";
import { config } from "./config.js";
import { logger } from "./lib/logger.js";
import { ModelRouter } from "./providers/router.js";
import { GatewayWsHandler } from "./gateway/ws-handler.js";
import { registerHealthRoutes } from "./api/v1/health.js";
import { registerModelsRoutes } from "./api/v1/models.js";
import { registerUserRoutes } from "./api/v1/user.js";
import { registerChatCompletionsRoutes } from "./api/v1/chat-completions.js";
import { registerValidateKeyRoutes } from "./api/internal/validate-key.js";
import { registerGatewayRoutes } from "./gateway-manager/routes.js";
import { registerGatewayProxyRoutes } from "./gateway-manager/proxy.js";
import { registerStorageRoutes } from "./storage/routes.js";

export async function createServer() {
  const app = Fastify({
    logger: false,
  });

  await app.register(cors, {
    origin: config.corsOrigins,
    credentials: true,
  });

  await app.register(websocket);

  const router = new ModelRouter();
  const wsHandler = new GatewayWsHandler(router);

  registerHealthRoutes(app);
  registerModelsRoutes(app, router);
  registerUserRoutes(app);
  registerChatCompletionsRoutes(app, router);
  registerValidateKeyRoutes(app);
  registerGatewayRoutes(app);
  registerGatewayProxyRoutes(app);
  registerStorageRoutes(app);

  app.register(async function (wsApp) {
    wsApp.get("/v1/gateway", { websocket: true }, (socket) => {
      wsHandler.handleConnection(socket);
    });
  });

  app.setErrorHandler((error: Error & { statusCode?: number }, _request, reply) => {
    logger.error({ err: error }, "Unhandled error");
    reply.code(error.statusCode || 500).send({
      error: error.message || "Internal server error",
    });
  });

  return app;
}

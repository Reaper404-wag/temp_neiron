import { config } from "./config.js";
import { logger } from "./lib/logger.js";
import { prisma } from "./lib/prisma.js";
import { createServer } from "./server.js";
import { startHealthMonitor, stopHealthMonitor } from "./gateway-manager/health-monitor.js";

async function main() {
  logger.info("Starting Нейрон Backend...");

  // Test database connection
  try {
    await prisma.$connect();
    logger.info("Database connected");
  } catch (err) {
    logger.fatal({ err }, "Failed to connect to database");
    process.exit(1);
  }

  // Create and start server
  const app = await createServer();

  try {
    await app.listen({ port: config.port, host: config.host });
    logger.info(
      { port: config.port, host: config.host },
      `Нейрон Backend running on http://${config.host}:${config.port}`,
    );
    logger.info({
      anthropic: (!!config.anthropicApiKey || !!config.anthropicAuthToken) ? "configured" : "not configured",
      openai: !!config.openaiApiKey ? "configured" : "not configured",
      ollama: config.ollamaBaseUrl,
    }, "AI providers status");
  } catch (err) {
    logger.fatal({ err }, "Failed to start server");
    process.exit(1);
  }

  // Start gateway health monitor
  startHealthMonitor();

  // Graceful shutdown
  const shutdown = async () => {
    logger.info("Shutting down...");
    stopHealthMonitor();
    await app.close();
    await prisma.$disconnect();
    process.exit(0);
  };

  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}

main();

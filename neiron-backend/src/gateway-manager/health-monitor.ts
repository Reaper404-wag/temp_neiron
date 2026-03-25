import { prisma } from "../lib/prisma.js";
import { logger } from "../lib/logger.js";
import { checkContainerHealth, getContainerState, startContainer } from "./docker-client.js";

const CHECK_INTERVAL = 30_000; // 30s
const IDLE_TIMEOUT = 24 * 60 * 60 * 1000; // 24h

let timer: ReturnType<typeof setInterval> | null = null;

async function checkAllGateways(): Promise<void> {
  try {
    const gateways = await prisma.$queryRaw<any[]>`
      SELECT * FROM user_gateways WHERE status = 'running'
    `;

    for (const gw of gateways) {
      try {
        const containerState = await getContainerState(gw.container_id);
        const healthy = await checkContainerHealth(gw.gateway_port);

        // Container crashed — auto-restart if enabled
        if (containerState !== "running" && gw.auto_restart) {
          logger.warn({ userId: gw.user_id, container: gw.container_name }, "Gateway container not running, restarting");
          try {
            await startContainer(gw.container_id);
            await logEvent(gw.user_id, gw.id, "auto-restarted", { previousState: containerState });
          } catch (err) {
            logger.error({ err, userId: gw.user_id }, "Failed to auto-restart gateway");
            await prisma.$executeRaw`
              UPDATE user_gateways SET status = 'error', updated_at = now() WHERE id = ${gw.id}
            `;
            await logEvent(gw.user_id, gw.id, "auto-restart-failed", { error: String(err) });
          }
          continue;
        }

        // Container died and no auto-restart
        if (containerState !== "running") {
          await prisma.$executeRaw`
            UPDATE user_gateways SET status = 'stopped', updated_at = now() WHERE id = ${gw.id}
          `;
          await logEvent(gw.user_id, gw.id, "stopped-by-monitor", { containerState });
          continue;
        }

        // Check idle timeout — stop if no activity for 24h
        const lastActivity = gw.last_activity ? new Date(gw.last_activity).getTime() : 0;
        const idleDuration = Date.now() - lastActivity;
        if (lastActivity > 0 && idleDuration > IDLE_TIMEOUT) {
          logger.info({ userId: gw.user_id, idleHours: Math.round(idleDuration / 3600000) }, "Stopping idle gateway");
          const { stopContainer } = await import("./docker-client.js");
          await stopContainer(gw.container_id).catch(() => {});
          await prisma.$executeRaw`
            UPDATE user_gateways SET status = 'stopped', updated_at = now() WHERE id = ${gw.id}
          `;
          await logEvent(gw.user_id, gw.id, "idle-stopped", { idleHours: Math.round(idleDuration / 3600000) });
          continue;
        }

        // Update health check timestamp
        await prisma.$executeRaw`
          UPDATE user_gateways SET last_health_check = now(), updated_at = now() WHERE id = ${gw.id}
        `;
      } catch (err) {
        logger.error({ err, gatewayId: gw.id }, "Error checking gateway health");
      }
    }
  } catch (err) {
    logger.error({ err }, "Health monitor cycle failed");
  }
}

async function logEvent(userId: string, gatewayId: string, event: string, details?: any): Promise<void> {
  const { randomBytes } = await import("node:crypto");
  const id = randomBytes(12).toString("hex");
  await prisma.$executeRaw`
    INSERT INTO gateway_events (id, user_id, gateway_id, event, details, created_at)
    VALUES (${id}, ${userId}, ${gatewayId}, ${event}, ${details ? JSON.stringify(details) : null}::jsonb, now())
  `;
}

export function startHealthMonitor(): void {
  if (timer) return;
  timer = setInterval(checkAllGateways, CHECK_INTERVAL);
  logger.info("Gateway health monitor started (30s interval, 24h idle timeout)");
  // Run first check after 10s
  setTimeout(checkAllGateways, 10_000);
}

export function stopHealthMonitor(): void {
  if (timer) {
    clearInterval(timer);
    timer = null;
    logger.info("Gateway health monitor stopped");
  }
}

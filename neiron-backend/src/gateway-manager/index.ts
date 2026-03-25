import { randomBytes } from "node:crypto";
import { writeInitialGatewayConfig } from "./config-writer.js";
import { prisma } from "../lib/prisma.js";
import { logger } from "../lib/logger.js";
import { allocateSlot, slotToGatewayPort, slotToBridgePort } from "./port-allocator.js";
import {
  createGatewayContainer,
  startContainer,
  stopContainer,
  removeContainer,
  getContainerState,
  checkContainerHealth,
} from "./docker-client.js";

const DATA_BASE = "/home/prakir/neiron-data/gateways";

export interface GatewayInfo {
  id: string;
  userId: string;
  containerName: string;
  gatewayPort: number;
  bridgePort: number;
  status: string;
  gatewayToken: string;
}

export interface GatewayStatus extends GatewayInfo {
  healthy: boolean;
  containerState: string;
}

function generateToken(): string {
  return randomBytes(32).toString("hex");
}

export class GatewayManager {
  async provision(userId: string): Promise<GatewayInfo> {
    const existing = await prisma.$queryRaw<any[]>`
      SELECT * FROM user_gateways WHERE user_id = ${userId}
    `;
    if (existing.length > 0) {
      throw new Error("Gateway already exists for this user");
    }

    const slot = await allocateSlot();
    const gatewayPort = slotToGatewayPort(slot);
    const bridgePort = slotToBridgePort(slot);
    const containerName = `openclaw-gw-${userId.slice(0, 12)}`;
    const gatewayToken = generateToken();

    // Create data directory and initial config
    writeInitialGatewayConfig(userId, gatewayToken);

    // Create container
    const containerId = await createGatewayContainer({
      userId,
      containerName,
      gatewayPort,
      bridgePort,
      gatewayToken,
      anthropicAuthToken: process.env.ANTHROPIC_AUTH_TOKEN || process.env.ANTHROPIC_OAUTH_TOKEN,
    });

    // Save to DB
    const id = randomBytes(12).toString("hex");
    await prisma.$executeRaw`
      INSERT INTO user_gateways (id, user_id, container_id, container_name, port_slot, gateway_port, bridge_port, gateway_token, status, auto_restart, created_at, updated_at)
      VALUES (${id}, ${userId}, ${containerId}, ${containerName}, ${slot}, ${gatewayPort}, ${bridgePort}, ${gatewayToken}, 'stopped', true, now(), now())
    `;

    await this.logEvent(userId, id, "provisioned");

    logger.info({ userId, containerName, gatewayPort }, "Gateway provisioned");

    return { id, userId, containerName, gatewayPort, bridgePort, status: "stopped", gatewayToken };
  }

  async start(userId: string): Promise<GatewayInfo> {
    const gw = await this.getGateway(userId);
    if (!gw) throw new Error("Gateway not found");
    if (!gw.container_id) throw new Error("Gateway has no container");

    // Skip if already running
    const state = await getContainerState(gw.container_id);
    if (state === "running") return this.toInfo(gw);

    await startContainer(gw.container_id);

    await prisma.$executeRaw`
      UPDATE user_gateways SET status = 'running', last_activity = now(), updated_at = now() WHERE user_id = ${userId}
    `;

    await this.logEvent(userId, gw.id, "started");

    return { ...this.toInfo(gw), status: "running" };
  }

  async stop(userId: string): Promise<void> {
    const gw = await this.getGateway(userId);
    if (!gw) throw new Error("Gateway not found");
    if (!gw.container_id) return;

    await stopContainer(gw.container_id).catch(() => {});

    await prisma.$executeRaw`
      UPDATE user_gateways SET status = 'stopped', updated_at = now() WHERE user_id = ${userId}
    `;

    await this.logEvent(userId, gw.id, "stopped");
  }

  async destroy(userId: string): Promise<void> {
    const gw = await this.getGateway(userId);
    if (!gw) throw new Error("Gateway not found");

    if (gw.container_id) {
      await removeContainer(gw.container_id).catch(() => {});
    }

    await prisma.$executeRaw`
      DELETE FROM user_gateways WHERE user_id = ${userId}
    `;

    await this.logEvent(userId, gw.id, "destroyed");
  }

  async status(userId: string): Promise<GatewayStatus | null> {
    const gw = await this.getGateway(userId);
    if (!gw) return null;

    const containerState = gw.container_id
      ? await getContainerState(gw.container_id)
      : "not_found";

    const healthy = gw.status === "running"
      ? await checkContainerHealth(gw.gateway_port)
      : false;

    // Sync status if container died
    if (gw.status === "running" && containerState !== "running") {
      await prisma.$executeRaw`
        UPDATE user_gateways SET status = 'stopped', updated_at = now() WHERE user_id = ${userId}
      `;
      gw.status = "stopped";
    }

    await prisma.$executeRaw`
      UPDATE user_gateways SET last_health_check = now() WHERE user_id = ${userId}
    `;

    return { ...this.toInfo(gw), healthy, containerState };
  }

  async listAll(): Promise<GatewayStatus[]> {
    const gateways = await prisma.$queryRaw<any[]>`
      SELECT * FROM user_gateways
    `;
    const results: GatewayStatus[] = [];
    for (const gw of gateways) {
      const containerState = gw.container_id
        ? await getContainerState(gw.container_id)
        : "not_found";
      const healthy = gw.status === "running"
        ? await checkContainerHealth(gw.gateway_port)
        : false;
      results.push({ ...this.toInfo(gw), healthy, containerState });
    }
    return results;
  }

  private async getGateway(userId: string): Promise<any | null> {
    const rows = await prisma.$queryRaw<any[]>`
      SELECT * FROM user_gateways WHERE user_id = ${userId}
    `;
    return rows[0] || null;
  }

  private toInfo(gw: any): GatewayInfo {
    return {
      id: gw.id,
      userId: gw.user_id,
      containerName: gw.container_name,
      gatewayPort: gw.gateway_port,
      bridgePort: gw.bridge_port,
      status: gw.status,
      gatewayToken: gw.gateway_token,
    };
  }

  private async logEvent(userId: string, gatewayId: string, event: string, details?: any): Promise<void> {
    const id = randomBytes(12).toString("hex");
    await prisma.$executeRaw`
      INSERT INTO gateway_events (id, user_id, gateway_id, event, details, created_at)
      VALUES (${id}, ${userId}, ${gatewayId}, ${event}, ${details ? JSON.stringify(details) : null}::jsonb, now())
    `;
  }
}

export const gatewayManager = new GatewayManager();

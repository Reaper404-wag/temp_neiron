import Docker from "dockerode";
import { logger } from "../lib/logger.js";

const docker = new Docker({ socketPath: "/var/run/docker.sock" });

const GATEWAY_IMAGE = "openclaw-gateway:latest";
const DATA_BASE = "/home/prakir/neiron-data/gateways";

export interface CreateContainerOptions {
  userId: string;
  containerName: string;
  gatewayPort: number;
  bridgePort: number;
  gatewayToken: string;
  anthropicAuthToken?: string;
}

export async function createGatewayContainer(opts: CreateContainerOptions): Promise<string> {
  const dataDir = `${DATA_BASE}/${opts.userId}`;

  const container = await docker.createContainer({
    Image: GATEWAY_IMAGE,
    name: opts.containerName,
    Env: [
      `OPENCLAW_GATEWAY_TOKEN=${opts.gatewayToken}`,
      `HOME=/home/node`,
      `NODE_OPTIONS=--max-old-space-size=1536`,
      `OLLAMA_BASE_URL=http://host.docker.internal:11434`,
      ...(opts.anthropicAuthToken ? [`ANTHROPIC_OAUTH_TOKEN=${opts.anthropicAuthToken}`] : []),
    ],
    ExposedPorts: {
      "18789/tcp": {},
      "18790/tcp": {},
    },
    HostConfig: {
      ExtraHosts: ["host.docker.internal:host-gateway"],
      PortBindings: {
        "18789/tcp": [{ HostPort: String(opts.gatewayPort) }],
        "18790/tcp": [{ HostPort: String(opts.bridgePort) }],
      },
      Binds: [
        `${dataDir}/.openclaw:/home/node/.openclaw`,
      ],
      Memory: 2048 * 1024 * 1024,
      NanoCpus: 1_000_000_000,
      RestartPolicy: { Name: "unless-stopped" },
    },
  });

  logger.info({ containerId: container.id, name: opts.containerName }, "Gateway container created");
  return container.id;
}

export async function startContainer(containerId: string): Promise<void> {
  const container = docker.getContainer(containerId);
  await container.start();
  logger.info({ containerId }, "Gateway container started");
}

export async function stopContainer(containerId: string): Promise<void> {
  const container = docker.getContainer(containerId);
  await container.stop({ t: 10 });
  logger.info({ containerId }, "Gateway container stopped");
}

export async function removeContainer(containerId: string): Promise<void> {
  const container = docker.getContainer(containerId);
  try {
    await container.stop({ t: 5 }).catch(() => {});
  } catch {}
  await container.remove({ force: true });
  logger.info({ containerId }, "Gateway container removed");
}

export async function getContainerState(containerId: string): Promise<string> {
  try {
    const container = docker.getContainer(containerId);
    const info = await container.inspect();
    return info.State.Status;
  } catch {
    return "not_found";
  }
}

export async function checkContainerHealth(gatewayPort: number): Promise<boolean> {
  try {
    const host = process.env.GATEWAY_HOST || "host.docker.internal";
    const res = await fetch(`http://${host}:${gatewayPort}/healthz`, {
      signal: AbortSignal.timeout(3000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

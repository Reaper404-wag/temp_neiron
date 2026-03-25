import { writeFileSync, mkdirSync, chownSync } from "node:fs";
import { join } from "node:path";

const DATA_BASE = "/home/prakir/neiron-data/gateways";
const NODE_UID = 1000;
const NODE_GID = 1000;

export function writeInitialGatewayConfig(userId: string, gatewayToken: string): void {
  const baseDir = join(DATA_BASE, userId);
  const clawDir = join(baseDir, ".openclaw");
  const configPath = join(clawDir, "openclaw.json");

  mkdirSync(clawDir, { recursive: true });

  const config = {
    gateway: {
      mode: "local",
      port: 18789,
      bind: "lan",
      trustedProxies: ["172.16.0.0/12", "10.0.0.0/8", "192.168.0.0/16", "127.0.0.1"],
      auth: {
        mode: "token",
        token: gatewayToken,
      },
      controlUi: {
        enabled: true,
        allowInsecureAuth: true,
        allowedOrigins: [
          "http://localhost:18789",
          "http://127.0.0.1:18789",
          "https://app.neiron.net",
          "https://neiron.net",
          "http://10.20.10.38:4322",
          "http://10.20.10.38:4321",
        ],
      },
      http: {
        endpoints: {
          chatCompletions: { enabled: true },
        },
      },
    },
  };

  writeFileSync(configPath, JSON.stringify(config, null, 2) + "\n");

  // chown to node user (UID 1000) so container can write
  try {
    chownSync(baseDir, NODE_UID, NODE_GID);
    chownSync(clawDir, NODE_UID, NODE_GID);
    chownSync(configPath, NODE_UID, NODE_GID);
  } catch {
    // May fail if not root — container will handle it
  }
}

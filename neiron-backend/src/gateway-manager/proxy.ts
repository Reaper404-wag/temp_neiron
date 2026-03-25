import type { FastifyInstance, FastifyRequest, FastifyReply } from "fastify";
import httpProxy from "http-proxy";
import { prisma } from "../lib/prisma.js";
import { logger } from "../lib/logger.js";

const GATEWAY_HOST = process.env.GATEWAY_HOST || "host.docker.internal";

const proxy = httpProxy.createProxyServer({
  ws: true,
  changeOrigin: true,
  xfwd: true,
});

proxy.on("error", (err, _req, res) => {
  logger.error({ err }, "Gateway proxy error");
  if (res && "writeHead" in res && typeof res.writeHead === "function") {
    try {
      (res as any).writeHead(502, { "Content-Type": "application/json" });
      (res as any).end(JSON.stringify({ error: "Gateway unavailable" }));
    } catch {}
  }
});

const gatewayCache = new Map<string, { port: number; token: string; ts: number }>();
const CACHE_TTL = 30_000;
const lastActivityUpdate = new Map<string, number>();
const ACTIVITY_THROTTLE = 60_000;

async function resolveGateway(userId: string): Promise<{ port: number; token: string } | null> {
  const cached = gatewayCache.get(userId);
  if (cached && Date.now() - cached.ts < CACHE_TTL) {
    return { port: cached.port, token: cached.token };
  }
  const rows = await prisma.$queryRaw<any[]>`
    SELECT gateway_port, gateway_token, status FROM user_gateways WHERE user_id = ${userId} LIMIT 1
  `;
  const gw = rows[0];
  if (!gw || gw.status !== "running") return null;
  const entry = { port: gw.gateway_port, token: gw.gateway_token, ts: Date.now() };
  gatewayCache.set(userId, entry);
  return { port: entry.port, token: entry.token };
}

function touchActivity(userId: string): void {
  const last = lastActivityUpdate.get(userId) || 0;
  if (Date.now() - last < ACTIVITY_THROTTLE) return;
  lastActivityUpdate.set(userId, Date.now());
  prisma.$executeRaw`
    UPDATE user_gateways SET last_activity = now() WHERE user_id = ${userId}
  `.catch((err: any) => logger.error({ err }, "Failed to update gateway activity"));
}

function injectAuth(headers: any, token: string): void {
  const existingCookie = headers.cookie || "";
  headers.cookie = existingCookie
    ? existingCookie + "; oc_token=" + token
    : "oc_token=" + token;
  if (!headers.authorization) {
    headers.authorization = "Bearer " + token;
  }
}

export function registerGatewayProxyRoutes(app: FastifyInstance): void {
  // Register proxy routes inside an encapsulated plugin to isolate content type parsing
  app.register(async function proxyPlugin(instance) {
    // Override content type parsers in this scope only
    instance.removeAllContentTypeParsers();
    instance.addContentTypeParser("*", function (_request: any, payload: any, done: any) {
      done(null, payload);
    });

    instance.all("/internal/gateway-proxy/:userId/*", async (request: FastifyRequest, reply: FastifyReply) => {
      const { userId } = request.params as { userId: string; "*": string };
      const wildcard = (request.params as { "*": string })["*"] || "";

      const gw = await resolveGateway(userId);
      if (!gw) {
        return reply.code(503).send({ error: "Gateway not running" });
      }

      touchActivity(userId);

      const target = "http://" + GATEWAY_HOST + ":" + gw.port;
      const rawUrl = request.raw.url || "";
      const qIdx = rawUrl.indexOf("?");
      const qs = qIdx >= 0 ? rawUrl.slice(qIdx) : "";
      request.raw.url = "/" + wildcard + qs;

      injectAuth(request.raw.headers, gw.token);

      return new Promise<void>((resolve) => {
        reply.hijack();
        proxy.web(request.raw, reply.raw, { target, buffer: request.body as any }, (err) => {
          if (err) {
            logger.error({ err, userId }, "Proxy web error");
            try {
              reply.raw.writeHead(502);
              reply.raw.end("Gateway unavailable");
            } catch {}
          }
          resolve();
        });
      });
    });
  });

  // WebSocket upgrades
  app.server.on("upgrade", async (req, socket, head) => {
    const url = req.url || "";
    const match = url.match(/^\/internal\/gateway-proxy\/([a-zA-Z0-9_-]+)\/(.*)/);
    if (!match) return;

    const userId = match[1];
    const path = "/" + (match[2] || "");

    const gw = await resolveGateway(userId);
    if (!gw) { socket.destroy(); return; }

    touchActivity(userId);

    const target = "http://" + GATEWAY_HOST + ":" + gw.port;
    req.url = path;
    injectAuth(req.headers, gw.token);

    proxy.ws(req, socket, head, { target }, (err) => {
      logger.error({ err, userId }, "Proxy WS error");
      socket.destroy();
    });
  });

  logger.info("Gateway proxy routes registered");
}

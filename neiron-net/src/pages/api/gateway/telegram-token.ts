import type { APIRoute } from 'astro';

export const POST: APIRoute = async ({ request }) => {
  let body: { token?: string; gatewayToken?: string; userId?: string };
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON' }), {
      status: 400, headers: { 'Content-Type': 'application/json' },
    });
  }

  const botToken = body.token?.trim();
  const gatewayToken = body.gatewayToken?.trim();
  const userId = body.userId?.trim();

  if (!botToken || !botToken.includes(':')) {
    return new Response(JSON.stringify({ error: 'Invalid bot token' }), {
      status: 400, headers: { 'Content-Type': 'application/json' },
    });
  }

  if (!userId || !gatewayToken) {
    return new Response(JSON.stringify({ error: 'Missing userId or gatewayToken' }), {
      status: 400, headers: { 'Content-Type': 'application/json' },
    });
  }

  // Verify gateway token matches config
  const fs = await import('node:fs');
  const configPath = `/home/prakir/neiron-data/gateways/${userId}/.openclaw/openclaw.json`;

  try {
    if (!fs.existsSync(configPath)) {
      return new Response(JSON.stringify({ error: 'Gateway not found' }), {
        status: 404, headers: { 'Content-Type': 'application/json' },
      });
    }

    const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));

    // Verify token
    if (config.gateway?.auth?.token !== gatewayToken) {
      return new Response(JSON.stringify({ error: 'Invalid gateway token' }), {
        status: 403, headers: { 'Content-Type': 'application/json' },
      });
    }

    // Update telegram config
    if (!config.channels) config.channels = {};
    config.channels.telegram = {
      enabled: true,
      botToken: botToken,
      dmPolicy: "pairing",
      groups: { "*": { requireMention: true } }
    };

    fs.writeFileSync(configPath, JSON.stringify(config, null, 2));

    // Gateway will auto-detect config change and restart
    return new Response(JSON.stringify({ ok: true, message: 'Telegram connected' }), {
      status: 200, headers: { 'Content-Type': 'application/json' },
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500, headers: { 'Content-Type': 'application/json' },
    });
  }
};

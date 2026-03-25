import type { APIRoute } from 'astro';

type ChannelType = 'telegram' | 'discord';

const CHANNEL_CONFIGS: Record<ChannelType, (token: string) => Record<string, any>> = {
  telegram: (token) => ({
    enabled: true,
    botToken: token,
    dmPolicy: 'open',
    allowFrom: ['*'],
    groupPolicy: 'open',
    groupAllowFrom: ['*'],
    groups: { '*': { requireMention: true } },
  }),
  discord: (token) => ({
    enabled: true,
    botToken: token,
    dmPolicy: 'open',
    allowFrom: ['*'],
  }),
};

export const POST: APIRoute = async ({ request }) => {
  let body: { token?: string; gatewayToken?: string; userId?: string; channel?: string };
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
  const channel = (body.channel?.trim() || 'telegram') as ChannelType;

  if (!botToken || !botToken.includes(':')) {
    return new Response(JSON.stringify({ error: 'Некорректный токен бота' }), {
      status: 400, headers: { 'Content-Type': 'application/json' },
    });
  }

  if (!userId || !gatewayToken) {
    return new Response(JSON.stringify({ error: 'Не указан userId или gatewayToken' }), {
      status: 400, headers: { 'Content-Type': 'application/json' },
    });
  }

  if (!CHANNEL_CONFIGS[channel]) {
    return new Response(JSON.stringify({ error: `Канал "${channel}" не поддерживается` }), {
      status: 400, headers: { 'Content-Type': 'application/json' },
    });
  }

  const fs = await import('node:fs');
  const configPath = `/home/prakir/neiron-data/gateways/${userId}/.openclaw/openclaw.json`;

  try {
    if (!fs.existsSync(configPath)) {
      return new Response(JSON.stringify({ error: 'Шлюз не найден' }), {
        status: 404, headers: { 'Content-Type': 'application/json' },
      });
    }

    const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));

    if (config.gateway?.auth?.token !== gatewayToken) {
      return new Response(JSON.stringify({ error: 'Неверный токен шлюза' }), {
        status: 403, headers: { 'Content-Type': 'application/json' },
      });
    }

    if (!config.channels) config.channels = {};
    config.channels[channel] = CHANNEL_CONFIGS[channel](botToken);

    fs.writeFileSync(configPath, JSON.stringify(config, null, 2));

    // Restart gateway via backend internal API
    try {
      await fetch(`http://127.0.0.1:3101/internal/gateway-action/${userId}/stop`, { method: 'POST' });
      await new Promise(r => setTimeout(r, 2000));
      await fetch(`http://127.0.0.1:3101/internal/gateway-action/${userId}/start`, { method: 'POST' });
    } catch (restartErr: any) {
      // Non-fatal — gateway may also auto-detect config changes
    }

    const channelNames: Record<string, string> = { telegram: 'Telegram', discord: 'Discord' };
    return new Response(JSON.stringify({ ok: true, message: `${channelNames[channel] || channel} подключён` }), {
      status: 200, headers: { 'Content-Type': 'application/json' },
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500, headers: { 'Content-Type': 'application/json' },
    });
  }
};

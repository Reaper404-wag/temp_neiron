import type { APIRoute } from 'astro';

const BACKEND_URL = process.env.BACKEND_INTERNAL_URL || 'http://backend:3100';

export const POST: APIRoute = async ({ request, locals }) => {
  if (!locals.user) {
    return new Response(JSON.stringify({ error: 'Необходима авторизация' }), {
      status: 401, headers: { 'Content-Type': 'application/json' },
    });
  }

  const body = await request.json();
  const provider = body.provider;
  if (!provider || !['yandex-disk', 'google-drive'].includes(provider)) {
    return new Response(JSON.stringify({ error: 'Invalid provider' }), {
      status: 400, headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    const res = await fetch(`${BACKEND_URL}/internal/storage-disconnect/${locals.user.id}/${provider}`, { method: 'POST' });
    const data = await res.json();
    return new Response(JSON.stringify(data), {
      status: res.status, headers: { 'Content-Type': 'application/json' },
    });
  } catch {
    return new Response(JSON.stringify({ error: 'Ошибка отключения хранилища' }), {
      status: 500, headers: { 'Content-Type': 'application/json' },
    });
  }
};

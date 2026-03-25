import type { APIRoute } from 'astro';

const BACKEND_URL = process.env.BACKEND_INTERNAL_URL || 'http://backend:3100';

export const POST: APIRoute = async ({ locals }) => {
  if (!locals.user) {
    return new Response(JSON.stringify({ error: 'Необходима авторизация' }), {
      status: 401, headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    const res = await fetch(`${BACKEND_URL}/internal/gateway-action/${locals.user.id}/provision`, { method: 'POST' });
    const data = await res.json();
    return new Response(JSON.stringify(data), {
      status: res.status, headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: 'Ошибка создания шлюза' }), {
      status: 500, headers: { 'Content-Type': 'application/json' },
    });
  }
};

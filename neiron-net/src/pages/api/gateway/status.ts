import type { APIRoute } from 'astro';

const BACKEND_URL = process.env.BACKEND_INTERNAL_URL || 'http://backend:3100';

export const GET: APIRoute = async ({ locals }) => {
  if (!locals.user) {
    return new Response(JSON.stringify({ error: 'Необходима авторизация' }), {
      status: 401, headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    const res = await fetch(`${BACKEND_URL}/internal/gateway-status/${locals.user.id}`);
    const data = await res.json();
    return new Response(JSON.stringify({ ...data, userId: locals.user.id }), {
      status: 200, headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: 'Шлюз недоступен', gateway: null, userId: locals.user.id }), {
      status: 200, headers: { 'Content-Type': 'application/json' },
    });
  }
};

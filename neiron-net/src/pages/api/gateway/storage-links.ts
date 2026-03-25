import type { APIRoute } from 'astro';

const BACKEND_URL = process.env.BACKEND_INTERNAL_URL || 'http://backend:3100';

export const GET: APIRoute = async ({ locals }) => {
  if (!locals.user) {
    return new Response(JSON.stringify({ error: 'Необходима авторизация' }), {
      status: 401, headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    const res = await fetch(`${BACKEND_URL}/internal/storage-links/${locals.user.id}`);
    const data = await res.json();
    return new Response(JSON.stringify(data), {
      status: 200, headers: { 'Content-Type': 'application/json' },
    });
  } catch {
    return new Response(JSON.stringify({ ok: true, links: [] }), {
      status: 200, headers: { 'Content-Type': 'application/json' },
    });
  }
};

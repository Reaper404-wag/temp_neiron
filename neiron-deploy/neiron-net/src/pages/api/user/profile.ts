import type { APIRoute } from 'astro';
import { prisma } from '../../../lib/prisma';

export const GET: APIRoute = async ({ locals }) => {
  if (!locals.user) {
    return new Response(JSON.stringify({ error: 'Необходима авторизация' }), {
      status: 401, headers: { 'Content-Type': 'application/json' },
    });
  }

  return new Response(JSON.stringify({
    user: {
      id: locals.user.id,
      email: locals.user.email,
      name: locals.user.name || '',
      createdAt: locals.user.createdAt.toISOString(),
    },
  }), {
    status: 200, headers: { 'Content-Type': 'application/json' },
  });
};

export const PUT: APIRoute = async ({ request, locals }) => {
  if (!locals.user) {
    return new Response(JSON.stringify({ error: 'Необходима авторизация' }), {
      status: 401, headers: { 'Content-Type': 'application/json' },
    });
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ error: 'Некорректное тело запроса' }), {
      status: 400, headers: { 'Content-Type': 'application/json' },
    });
  }

  if (body.name !== undefined) {
    await prisma.user.update({
      where: { id: locals.user.id },
      data: { name: String(body.name) },
    });
  }

  return new Response(JSON.stringify({ message: 'Профиль обновлён' }), {
    status: 200, headers: { 'Content-Type': 'application/json' },
  });
};

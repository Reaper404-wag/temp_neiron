import type { APIRoute } from 'astro';
import { prisma } from '../../../lib/prisma';

export const GET: APIRoute = async ({ locals }) => {
  if (!locals.user) {
    return new Response(JSON.stringify({ error: 'Необходима авторизация' }), {
      status: 401, headers: { 'Content-Type': 'application/json' },
    });
  }

  // Fetch emailVerified directly from DB since Better Auth session may not include it
  const dbUser = await prisma.user.findUnique({
    where: { id: locals.user.id },
    select: { emailVerified: true },
  });

  return new Response(JSON.stringify({
    user: {
      id: locals.user.id,
      email: locals.user.email,
      name: locals.user.name || '',
      createdAt: locals.user.createdAt.toISOString(),
      emailVerified: dbUser?.emailVerified ?? false,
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
    const name = String(body.name).trim();
    if (!name) {
      return new Response(JSON.stringify({ error: 'Имя не может быть пустым' }), {
        status: 400, headers: { 'Content-Type': 'application/json' },
      });
    }
    if (name.length > 100) {
      return new Response(JSON.stringify({ error: 'Имя слишком длинное (макс. 100 символов)' }), {
        status: 400, headers: { 'Content-Type': 'application/json' },
      });
    }
    await prisma.user.update({
      where: { id: locals.user.id },
      data: { name },
    });
  }

  return new Response(JSON.stringify({ message: 'Профиль обновлён' }), {
    status: 200, headers: { 'Content-Type': 'application/json' },
  });
};

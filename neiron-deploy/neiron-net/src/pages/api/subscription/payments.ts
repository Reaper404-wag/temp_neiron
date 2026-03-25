import type { APIRoute } from 'astro';
import { getSubscriptionByUserId, getPaymentsBySubscriptionId } from '../../../lib/db';

export const GET: APIRoute = async ({ locals }) => {
  if (!locals.user) {
    return new Response(JSON.stringify({ error: 'Необходима авторизация' }), {
      status: 401, headers: { 'Content-Type': 'application/json' },
    });
  }

  const sub = await getSubscriptionByUserId(locals.user.id);
  if (!sub) {
    return new Response(JSON.stringify({ payments: [] }), {
      status: 200, headers: { 'Content-Type': 'application/json' },
    });
  }

  const raw = await getPaymentsBySubscriptionId(sub.id);
  const payments = raw.map(p => ({
    id: p.id,
    amount: p.amount,
    status: p.status,
    createdAt: p.createdAt.toISOString(),
  }));

  return new Response(JSON.stringify({ payments }), {
    status: 200, headers: { 'Content-Type': 'application/json' },
  });
};

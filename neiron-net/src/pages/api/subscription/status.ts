import type { APIRoute } from 'astro';
import { getSubscriptionByUserId } from '../../../lib/db';

export const GET: APIRoute = async ({ locals }) => {
  if (!locals.user) {
    return new Response(JSON.stringify({ error: 'Необходима авторизация' }), {
      status: 401, headers: { 'Content-Type': 'application/json' },
    });
  }

  const sub = await getSubscriptionByUserId(locals.user.id);
  if (!sub) {
    return new Response(JSON.stringify({ subscription: null }), {
      status: 200, headers: { 'Content-Type': 'application/json' },
    });
  }

  return new Response(JSON.stringify({
    subscription: {
      id: sub.id,
      status: sub.status,
      planId: sub.planId,
      trialEndsAt: sub.trialEndsAt?.toISOString() ?? null,
      currentPeriodEnd: sub.currentPeriodEnd?.toISOString() ?? null,
      cancelledAt: sub.cancelledAt?.toISOString() ?? null,
    },
  }), {
    status: 200, headers: { 'Content-Type': 'application/json' },
  });
};

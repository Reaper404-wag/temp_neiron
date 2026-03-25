import type { APIRoute } from 'astro';
import { auth } from '../../../lib/auth';
import { getSubscriptionByUserId } from '../../../lib/db';
import { prisma } from "../../../lib/prisma";
import { getLimitsForPlan } from '../../../lib/api-key-limits';
import { logger } from '../../../lib/logger';

/**
 * GET  /api/keys — list user's API keys
 * POST /api/keys — create a new API key (with plan-based limits)
 */

export const GET: APIRoute = async ({ request, locals }) => {
  if (!locals.user) {
    return new Response(JSON.stringify({ error: 'Необходима авторизация' }), {
      status: 401, headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    const keys = await auth.api.listApiKeys({
      query: {},
      headers: request.headers,
    });

    return new Response(JSON.stringify({ keys }), {
      status: 200, headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    logger.error('API key list failed', { error: String(err) });
    return new Response(JSON.stringify({ error: 'Ошибка загрузки ключей' }), {
      status: 500, headers: { 'Content-Type': 'application/json' },
    });
  }
};

export const POST: APIRoute = async ({ request, locals }) => {
  if (!locals.user) {
    return new Response(JSON.stringify({ error: 'Необходима авторизация' }), {
      status: 401, headers: { 'Content-Type': 'application/json' },
    });
  }

  // Check subscription
  const sub = await getSubscriptionByUserId(locals.user.id);
  if (!sub || !['trial', 'active'].includes(sub.status)) {
    return new Response(JSON.stringify({ error: 'Для получения API-ключа необходима активная подписка' }), {
      status: 403, headers: { 'Content-Type': 'application/json' },
    });
  }

  let body: { name?: string } = {};
  try {
    body = await request.json();
  } catch {
    // empty body OK
  }

  const limits = getLimitsForPlan(sub.planId);

    // Check API key limit per plan
    const MAX_KEYS: Record<string, number> = { standard: 5, business: 20 };
    const maxKeys = MAX_KEYS[sub.planId] || 5;
    const existingKeys = await prisma.$queryRaw`SELECT COUNT(*) as count FROM api_keys WHERE user_id = ${locals.user.id}`;
    const keyCount = Number(existingKeys[0]?.count || 0);
    if (keyCount >= maxKeys) {
      return new Response(JSON.stringify({ error: `Достигнут лимит API-ключей (${maxKeys}) для вашего тарифа` }), {
        status: 429, headers: { 'Content-Type': 'application/json' },
      });
    }

  try {
    const result = await auth.api.createApiKey({
      body: {
        name: body.name || 'API Key',
        prefix: 'neiron',
        userId: locals.user.id,
        rateLimitEnabled: true,
        rateLimitMax: limits.rateLimitMax,
        rateLimitTimeWindow: limits.rateLimitTimeWindow,
        remaining: limits.remaining,
        refillAmount: limits.refillAmount,
        refillInterval: limits.refillInterval,
        metadata: { planId: sub.planId },
        lastRefillAt: new Date(),
      },
    });

    logger.info('API key created', { userId: locals.user.id, planId: sub.planId });

    return new Response(JSON.stringify({
      key: result.key, // Raw key — shown only once
      id: result.id,
      name: result.name,
    }), {
      status: 201, headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    logger.error('API key creation failed', { error: String(err) });
    return new Response(JSON.stringify({ error: 'Не удалось создать ключ' }), {
      status: 500, headers: { 'Content-Type': 'application/json' },
    });
  }
};

import type { APIRoute } from 'astro';
import { prisma } from '../../../lib/prisma';
import { logger } from '../../../lib/logger';

/**
 * GET /api/usage/today — usage stats for current user today
 */
export const GET: APIRoute = async ({ locals }) => {
  if (!locals.user) {
    return new Response(JSON.stringify({ error: 'Необходима авторизация' }), {
      status: 401, headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const logs = await prisma.usageLog.findMany({
      where: {
        userId: locals.user.id,
        createdAt: { gte: todayStart },
      },
      select: {
        model: true,
        promptTokens: true,
        completionTokens: true,
        totalTokens: true,
      },
    });

    const requests = logs.length;
    const totalTokens = logs.reduce((sum, l) => sum + l.totalTokens, 0);
    const uniqueModels = new Set(logs.map(l => l.model)).size;

    // Get remaining quota from first active API key
    const apiKey = await prisma.apikey.findFirst({
      where: { referenceId: locals.user.id, enabled: true },
      select: { remaining: true },
    });

    return new Response(JSON.stringify({
      requests,
      totalTokens,
      uniqueModels,
      remaining: apiKey?.remaining ?? null,
    }), {
      status: 200, headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    logger.error('Usage stats failed', { error: String(err) });
    return new Response(JSON.stringify({ error: 'Ошибка загрузки статистики' }), {
      status: 500, headers: { 'Content-Type': 'application/json' },
    });
  }
};

import type { APIRoute } from 'astro';
import { getSubscriptionByUserId, updateSubscription } from '../../../lib/db';
import { logger } from '../../../lib/logger';

export const POST: APIRoute = async ({ locals }) => {
  if (!locals.user) {
    return new Response(JSON.stringify({ error: 'Необходима авторизация' }), {
      status: 401, headers: { 'Content-Type': 'application/json' },
    });
  }

  const sub = await getSubscriptionByUserId(locals.user.id);
  if (!sub || !['pending', 'trial', 'active'].includes(sub.status)) {
    return new Response(JSON.stringify({ error: 'Активная подписка не найдена' }), {
      status: 404, headers: { 'Content-Type': 'application/json' },
    });
  }

  await updateSubscription(sub.id, {
    status: 'cancelled',
    cancelledAt: new Date(),
  });

  logger.info('Subscription cancelled', { userId: locals.user.id, subscriptionId: sub.id });

  // Build correct message based on actual dates
  let message = 'Подписка отменена.';
  if (sub.status === 'trial' && sub.trialEndsAt) {
    const endDate = new Date(sub.trialEndsAt).toLocaleDateString('ru-RU');
    message = `Подписка отменена. Доступ сохранится до ${endDate} (конец пробного периода).`;
  } else if (sub.status === 'active' && sub.currentPeriodEnd) {
    const endDate = new Date(sub.currentPeriodEnd).toLocaleDateString('ru-RU');
    message = `Подписка отменена. Доступ сохранится до ${endDate}.`;
  }

  return new Response(JSON.stringify({ message }), {
    status: 200, headers: { 'Content-Type': 'application/json' },
  });
};

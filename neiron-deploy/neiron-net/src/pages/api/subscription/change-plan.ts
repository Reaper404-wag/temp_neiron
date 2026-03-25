import type { APIRoute } from 'astro';
import { getSubscriptionByUserId, changeSubscriptionPlan } from '../../../lib/db';
import { getPlan } from '../../../lib/plans';
import { logger } from '../../../lib/logger';

export const POST: APIRoute = async ({ request, locals }) => {
  if (!locals.user) {
    return new Response(JSON.stringify({ error: 'Необходима авторизация' }), {
      status: 401, headers: { 'Content-Type': 'application/json' },
    });
  }

  let newPlanId: string;
  try {
    const body = await request.json();
    newPlanId = body.planId;
  } catch {
    return new Response(JSON.stringify({ error: 'Некорректный запрос' }), {
      status: 400, headers: { 'Content-Type': 'application/json' },
    });
  }

  const plan = getPlan(newPlanId);
  if (!plan || plan.price === 0) {
    return new Response(JSON.stringify({ error: 'Тариф не найден' }), {
      status: 400, headers: { 'Content-Type': 'application/json' },
    });
  }

  const sub = await getSubscriptionByUserId(locals.user.id);
  if (!sub || !['trial', 'active'].includes(sub.status)) {
    return new Response(JSON.stringify({ error: 'Нет активной подписки' }), {
      status: 404, headers: { 'Content-Type': 'application/json' },
    });
  }

  if (sub.planId === newPlanId) {
    return new Response(JSON.stringify({ error: 'Вы уже на этом тарифе' }), {
      status: 409, headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    const updated = await changeSubscriptionPlan(sub.id, newPlanId);

    logger.info('Plan changed', {
      userId: locals.user.id,
      oldPlan: sub.planId,
      newPlan: newPlanId,
    });

    return new Response(JSON.stringify({
      message: `Тариф изменён на «${plan.name}». Новая стоимость будет применена при следующем списании.`,
      subscription: {
        id: updated.id,
        planId: updated.planId,
        status: updated.status,
      },
    }), {
      status: 200, headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    logger.error('Plan change failed', { error: String(err) });
    return new Response(JSON.stringify({ error: 'Не удалось сменить тариф' }), {
      status: 500, headers: { 'Content-Type': 'application/json' },
    });
  }
};

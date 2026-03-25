import type { APIRoute } from 'astro';
import { createSubscription, getSubscriptionByUserId, reactivateSubscription } from '../../lib/db';
import { createPayment } from '../../lib/yokassa';
import { getPlan } from '../../lib/plans';
import { logger } from '../../lib/logger';

const SITE_URL = import.meta.env.PUBLIC_SITE_URL || 'https://neiron.net';

export const POST: APIRoute = async ({ request, locals }) => {
  try {
    const user = locals.user;
    if (!user) {
      return new Response(JSON.stringify({ error: 'Необходима авторизация' }), {
        status: 401, headers: { 'Content-Type': 'application/json' },
      });
    }

    // Check email verification
    const { prisma } = await import('../../lib/prisma');
    const dbUser = await prisma.user.findUnique({ where: { id: user.id }, select: { emailVerified: true } });
    if (!dbUser?.emailVerified) {
      return new Response(JSON.stringify({ error: 'Подтвердите email перед оформлением подписки' }), {
        status: 403, headers: { 'Content-Type': 'application/json' },
      });
    }

    // Get plan from request body (default to standard)
    let planId = 'standard';
    try {
      const body = await request.json();
      if (body.planId) planId = body.planId;
    } catch {
      // empty body is OK, use default
    }

    const plan = getPlan(planId);
    if (!plan || plan.price === 0) {
      return new Response(JSON.stringify({ error: 'Тариф не найден' }), {
        status: 400, headers: { 'Content-Type': 'application/json' },
      });
    }

    const existing = await getSubscriptionByUserId(user.id);
    if (existing && ['trial', 'active'].includes(existing.status)) {
      return new Response(JSON.stringify({ error: 'У вас уже есть активная подписка' }), {
        status: 409, headers: { 'Content-Type': 'application/json' },
      });
    }

    // Reuse pending subscription, reactivate cancelled/expired, or create new
    let subscription;
    try {
      if (existing && existing.status === 'pending') {
        // Pending — retry payment creation
        subscription = existing;
        if (existing.planId !== planId) {
          subscription = await reactivateSubscription(existing.id, planId);
        }
      } else if (existing) {
        subscription = await reactivateSubscription(existing.id, planId);
      } else {
        subscription = await createSubscription(user.id, planId);
      }
    } catch (err) {
      logger.warn('Subscription creation conflict', { userId: user.id, error: String(err) });
      return new Response(JSON.stringify({ error: 'У вас уже есть активная подписка' }), {
        status: 409, headers: { 'Content-Type': 'application/json' },
      });
    }

    const payment = await createPayment({
      amount: 1, // 1 RUB for card binding
      description: `Привязка карты — neiron.net — тариф ${plan.name}`,
      returnUrl: `${SITE_URL}/success?sub=${subscription.id}`,
      savePaymentMethod: true,
      capture: false,
      metadata: {
        subscription_id: subscription.id,
        user_id: user.id,
        plan_id: planId,
      },
    });

    if (!payment.confirmation?.confirmation_url) {
      logger.error('YoKassa no confirmation URL', { paymentId: payment.id });
      return new Response(JSON.stringify({ error: 'Не удалось создать платёж' }), {
        status: 502, headers: { 'Content-Type': 'application/json' },
      });
    }

    logger.info('Subscription created', { userId: user.id, subscriptionId: subscription.id, planId, paymentId: payment.id });

    return new Response(JSON.stringify({
      confirmationUrl: payment.confirmation.confirmation_url,
      subscriptionId: subscription.id,
    }), {
      status: 200, headers: { 'Content-Type': 'application/json' },
    });
  } catch (err: any) {
    logger.error('Subscribe error', { error: String(err), cause: String(err?.cause), stack: err?.stack?.slice(0, 500) });
    return new Response(JSON.stringify({ error: 'Ошибка сервера' }), {
      status: 500, headers: { 'Content-Type': 'application/json' },
    });
  }
};

import type { APIRoute } from 'astro';
import { getSubscriptionById, updateSubscription, createPaymentRecord, getPaymentByYokassaId } from '../../../lib/db';
import { cancelPayment } from '../../../lib/yokassa';
import { logger } from '../../../lib/logger';

/** Idempotent payment record creation — skip if yokassaPaymentId already exists (#3) */
async function safeCreatePayment(subscriptionId: string, yokassaPaymentId: string, amount: number, status: string) {
  const existing = await getPaymentByYokassaId(yokassaPaymentId);
  if (existing) {
    logger.info('Payment record already exists, skipping', { yokassaPaymentId });
    return existing;
  }
  return createPaymentRecord(subscriptionId, yokassaPaymentId, amount, status);
}

/**
 * ЮKassa Webhook handler
 * Receives payment notifications from YoKassa
 *
 * Events handled:
 * - payment.waiting_for_capture: Card bind payment — cancel hold, save payment method
 * - payment.succeeded: Recurring charge succeeded — activate subscription
 * - payment.canceled: Payment failed — mark subscription as past_due
 */

// YoKassa webhook source IPs (https://yookassa.ru/developers/using-api/webhooks)
const YOKASSA_IPS = [
  '185.71.76.0/27',
  '185.71.77.0/27',
  '77.75.153.0/25',
  '77.75.156.11',
  '77.75.156.35',
  '77.75.154.128/25',
  '2a02:5180::/32',
];

function ipToUint32(ip: string): number {
  return ip.split('.').reduce((acc, oct) => (acc >>> 0) * 256 + parseInt(oct), 0) >>> 0;
}

function ipInCIDR(ip: string, cidr: string): boolean {
  if (!cidr.includes('/')) return ip === cidr;
  const [range, bits] = cidr.split('/');
  const mask = bits === '0' ? 0 : (~0 << (32 - parseInt(bits))) >>> 0;
  return (ipToUint32(ip) & mask) === (ipToUint32(range) & mask);
}

function isYoKassaIP(ip: string): boolean {
  // Skip IP check in development
  if (import.meta.env.DEV) return true;
  // IPv6 YoKassa range — simplified check
  if (ip.startsWith('2a02:5180:')) return true;
  // IPv4 check
  return YOKASSA_IPS.some(cidr => ipInCIDR(ip, cidr));
}

function getClientIP(request: Request): string {
  return request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
    || request.headers.get('x-real-ip')
    || '127.0.0.1';
}

export const POST: APIRoute = async ({ request }) => {
  const ip = getClientIP(request);

  // Verify webhook source IP (#2)
  if (!isYoKassaIP(ip)) {
    logger.warn('Webhook from unauthorized IP', { ip });
    return new Response('Forbidden', { status: 403 });
  }

  try {
    const body = await request.json();
    const event = body.event;
    const payment = body.object;

    if (!event || !payment) {
      return new Response('Bad request', { status: 400 });
    }

    const subscriptionId = payment.metadata?.subscription_id;
    if (!subscriptionId) {
      return new Response('OK', { status: 200 });
    }

    logger.info('Webhook received', { event, paymentId: payment.id, subscriptionId });

    const subscription = await getSubscriptionById(subscriptionId);
    if (!subscription) {
      logger.error('Webhook: subscription not found', { subscriptionId });
      return new Response('OK', { status: 200 });
    }

    switch (event) {
      case 'payment.waiting_for_capture': {
        const paymentMethodId = payment.payment_method?.id;
        if (paymentMethodId) {
          // Card bound — activate trial period (7 days)
          const trialEndsAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
          await updateSubscription(subscriptionId, {
            paymentMethodId,
            status: 'trial' as any,
          });
          // Also set trialEndsAt via direct prisma update
          const { prisma } = await import('../../../lib/prisma');
          await prisma.subscription.update({
            where: { id: subscriptionId },
            data: { trialEndsAt },
          });
        }
        try {
          await cancelPayment(payment.id);
        } catch (err) {
          logger.error('Failed to cancel hold', { paymentId: payment.id, error: String(err) });
        }
        await safeCreatePayment(subscriptionId, payment.id, 1, 'cancelled_hold');
        logger.info('Card bound, trial activated', { subscriptionId, paymentMethodId });
        break;
      }

      case 'payment.succeeded': {
        const amount = parseFloat(payment.amount?.value || '0');
        await safeCreatePayment(subscriptionId, payment.id, amount, 'succeeded');
        const now = new Date();
        const periodEnd = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
        await updateSubscription(subscriptionId, {
          status: 'active',
          currentPeriodStart: now,
          currentPeriodEnd: periodEnd,
        });
        logger.info('Payment succeeded', { subscriptionId, amount });
        break;
      }

      case 'payment.canceled': {
        await safeCreatePayment(subscriptionId, payment.id, 0, 'cancelled');
        // If subscription is already in trial, this is just the hold cancellation
        // from card binding — do NOT mark as past_due
        const amount = parseFloat(payment.amount?.value || '0');
        if (subscription.status === 'trial' && amount <= 1) {
          logger.info('Hold cancelled after card bind (expected), keeping trial', { subscriptionId });
        } else {
          await updateSubscription(subscriptionId, { status: 'past_due' });
          logger.warn('Payment cancelled', { subscriptionId });
        }
        break;
      }
    }

    return new Response('OK', { status: 200 });
  } catch (err) {
    logger.error('Webhook error', { error: String(err) });
    return new Response('Internal error', { status: 500 });
  }
};

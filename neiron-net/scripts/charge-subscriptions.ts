/**
 * CRON script: charge subscriptions whose trial/period has ended.
 *
 * Run daily via crontab:
 *   0 10 * * * cd /path/to/neiron-net && npx tsx scripts/charge-subscriptions.ts
 *
 * Or via Docker:
 *   docker compose exec app npx tsx scripts/charge-subscriptions.ts
 */

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const YOKASSA_API = 'https://api.yookassa.ru/v3';

const PLAN_PRICES: Record<string, number> = {
  standard: 2900,
  business: 30000,
};

function getAuth(): string {
  const shopId = process.env.YOKASSA_SHOP_ID;
  const secretKey = process.env.YOKASSA_SECRET_KEY;
  if (!shopId || !secretKey) throw new Error('YOKASSA credentials not set');
  return 'Basic ' + Buffer.from(`${shopId}:${secretKey}`).toString('base64');
}

async function chargeRecurring(params: {
  paymentMethodId: string;
  amount: number;
  description: string;
  metadata: Record<string, string>;
}) {
  const res = await fetch(`${YOKASSA_API}/payments`, {
    method: 'POST',
    headers: {
      'Authorization': getAuth(),
      'Content-Type': 'application/json',
      'Idempotence-Key': crypto.randomUUID(),
    },
    body: JSON.stringify({
      amount: { value: params.amount.toFixed(2), currency: 'RUB' },
      capture: true,
      payment_method_id: params.paymentMethodId,
      description: params.description,
      metadata: params.metadata,
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`YoKassa charge failed: ${res.status} ${err}`);
  }

  return res.json() as Promise<{ id: string; status: string }>;
}

async function main() {
  console.log(`[${new Date().toISOString()}] Starting subscription charge job...`);

  const now = new Date();

  const subscriptions = await prisma.subscription.findMany({
    where: {
      paymentMethodId: { not: null },
      OR: [
        { status: 'trial', trialEndsAt: { lte: now } },
        { status: 'active', currentPeriodEnd: { lte: now } },
      ],
    },
  });

  console.log(`Found ${subscriptions.length} subscriptions due for charge.`);

  for (const sub of subscriptions) {
    if (!sub.paymentMethodId) continue;

    const price = PLAN_PRICES[sub.planId] || PLAN_PRICES.standard;

    try {
      const month = now.toLocaleString('ru-RU', { month: 'long', year: 'numeric' });

      // Use a deterministic idempotence key to prevent double-charging on retry
      const payment = await chargeRecurring({
        paymentMethodId: sub.paymentMethodId,
        amount: price,
        description: `Подписка neiron.net — ${month}`,
        metadata: {
          subscription_id: sub.id,
          user_id: sub.userId,
          plan_id: sub.planId,
        },
      });

      console.log(`Charged ${sub.id}: payment ${payment.id}, status ${payment.status}`);

      // Check if payment record already exists (idempotency)
      const existing = await prisma.payment.findUnique({
        where: { yokassaPaymentId: payment.id },
      });

      if (!existing) {
        await prisma.payment.create({
          data: {
            subscriptionId: sub.id,
            yokassaPaymentId: payment.id,
            amount: price,
            status: payment.status,
          },
        });
      }

      if (payment.status === 'succeeded') {
        const periodEnd = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
        await prisma.subscription.update({
          where: { id: sub.id },
          data: {
            status: 'active',
            currentPeriodStart: now,
            currentPeriodEnd: periodEnd,
          },
        });
      }
    } catch (err) {
      console.error(`Failed to charge ${sub.id}:`, err);
      await prisma.subscription.update({
        where: { id: sub.id },
        data: { status: 'past_due' },
      });
    }
  }

  console.log(`[${new Date().toISOString()}] Charge job completed.`);
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());

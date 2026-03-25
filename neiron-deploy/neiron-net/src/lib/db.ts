/**
 * Database layer using Prisma + PostgreSQL.
 * Auth-related queries are handled by Better Auth.
 * This file handles business logic (subscriptions, payments).
 */

import { prisma } from './prisma';
import type { Subscription, Payment } from '@prisma/client';

export type { Subscription, Payment };

// ─── Subscriptions ───

export async function createSubscription(userId: string, planId: string = 'standard'): Promise<Subscription> {
  const now = new Date();
  const trialEndsAt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

  return prisma.subscription.create({
    data: {
      userId,
      planId,
      status: 'trial',
      trialEndsAt,
    },
  });
}

export async function reactivateSubscription(id: string, planId: string = 'standard'): Promise<Subscription> {
  const now = new Date();
  const trialEndsAt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

  return prisma.subscription.update({
    where: { id },
    data: {
      planId,
      status: 'trial',
      trialEndsAt,
      cancelledAt: null,
      currentPeriodStart: null,
      currentPeriodEnd: null,
      paymentMethodId: null,
    },
  });
}

export async function getSubscriptionByUserId(userId: string): Promise<Subscription | null> {
  return prisma.subscription.findUnique({ where: { userId } });
}

export async function getSubscriptionById(id: string): Promise<Subscription | null> {
  return prisma.subscription.findUnique({ where: { id } });
}

export async function changeSubscriptionPlan(id: string, newPlanId: string): Promise<Subscription> {
  return prisma.subscription.update({
    where: { id },
    data: { planId: newPlanId },
  });
}

export async function updateSubscription(
  id: string,
  updates: Partial<Pick<Subscription, 'status' | 'paymentMethodId' | 'currentPeriodStart' | 'currentPeriodEnd' | 'cancelledAt'>>,
): Promise<Subscription | null> {
  try {
    return await prisma.subscription.update({
      where: { id },
      data: updates,
    });
  } catch {
    return null;
  }
}

export async function getSubscriptionsDueForCharge(): Promise<Subscription[]> {
  const now = new Date();

  return prisma.subscription.findMany({
    where: {
      paymentMethodId: { not: null },
      OR: [
        { status: 'trial', trialEndsAt: { lte: now } },
        { status: 'active', currentPeriodEnd: { lte: now } },
      ],
    },
  });
}

// ─── Payments ───

export async function getPaymentByYokassaId(yokassaPaymentId: string): Promise<Payment | null> {
  return prisma.payment.findUnique({ where: { yokassaPaymentId } });
}

export async function createPaymentRecord(
  subscriptionId: string,
  yokassaPaymentId: string,
  amount: number,
  status: string,
): Promise<Payment> {
  return prisma.payment.create({
    data: {
      subscriptionId,
      yokassaPaymentId,
      amount,
      status,
    },
  });
}

export async function getPaymentsBySubscriptionId(subscriptionId: string): Promise<Payment[]> {
  return prisma.payment.findMany({
    where: { subscriptionId },
    orderBy: { createdAt: 'desc' },
  });
}

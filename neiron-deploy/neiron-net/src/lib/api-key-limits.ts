/**
 * API key rate limits per subscription plan.
 */

export interface PlanKeyLimits {
  rateLimitMax: number;
  rateLimitTimeWindow: number; // ms
  remaining: number;
  refillAmount: number;
  refillInterval: number; // ms
}

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;

export const PLAN_KEY_LIMITS: Record<string, PlanKeyLimits> = {
  standard: {
    rateLimitMax: 100,         // 100 req/min
    rateLimitTimeWindow: MINUTE,
    remaining: 1000,           // 1000 req/day quota
    refillAmount: 1000,
    refillInterval: DAY,
  },
  business: {
    rateLimitMax: 1000,        // 1000 req/min
    rateLimitTimeWindow: MINUTE,
    remaining: 50000,          // 50k req/day quota
    refillAmount: 50000,
    refillInterval: DAY,
  },
};

export function getLimitsForPlan(planId: string): PlanKeyLimits {
  return PLAN_KEY_LIMITS[planId] || PLAN_KEY_LIMITS.standard;
}

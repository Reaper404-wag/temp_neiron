import type { FastifyInstance } from "fastify";
import { authMiddleware } from "../../auth/middleware.js";
import { getUserUsageToday } from "../../usage/tracker.js";

// Quota limits by plan
const PLAN_QUOTAS: Record<string, number> = {
  standard: 1000,
  business: 50000,
};

export function registerUserRoutes(app: FastifyInstance): void {
  app.get("/v1/user", { preHandler: authMiddleware }, async (request) => {
    const key = request.apiKey!;
    const usage = await getUserUsageToday(key.userId);
    const limit = PLAN_QUOTAS[key.plan] || 1000;

    return {
      id: key.userId,
      name: key.userName,
      email: key.userEmail,
      plan: key.plan,
      subscriptionStatus: key.subscriptionStatus,
      usage: {
        requestsToday: usage.requestsToday,
        requestsLimit: limit,
        tokensToday: usage.tokensToday,
      },
      rateLimit: {
        remaining: key.remaining,
        maxPerMinute: key.rateLimitMax,
      },
    };
  });
}

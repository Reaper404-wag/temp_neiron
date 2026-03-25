import { prisma } from "../lib/prisma.js";
import { logger } from "../lib/logger.js";
import type { ChatUsage } from "../providers/types.js";

export async function trackUsage(
  userId: string,
  apiKeyId: string,
  model: string,
  provider: string,
  usage: ChatUsage,
  durationMs?: number,
): Promise<void> {
  try {
    await prisma.usageLog.create({
      data: {
        userId,
        apiKeyId,
        model,
        provider,
        promptTokens: usage.prompt_tokens,
        completionTokens: usage.completion_tokens,
        totalTokens: usage.total_tokens,
        durationMs,
      },
    });
  } catch (err) {
    // Non-blocking: don't fail the request if usage tracking fails
    logger.error({ err, userId, model }, "Failed to track usage");
  }
}

export async function getUserUsageToday(userId: string): Promise<{
  requestsToday: number;
  tokensToday: number;
}> {
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);

  const agg = await prisma.usageLog.aggregate({
    where: { userId, createdAt: { gte: startOfDay } },
    _count: { id: true },
    _sum: { totalTokens: true },
  });

  return {
    requestsToday: agg._count.id,
    tokensToday: agg._sum.totalTokens || 0,
  };
}

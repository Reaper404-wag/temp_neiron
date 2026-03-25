import { createHash } from "node:crypto";
import { prisma } from "../lib/prisma.js";
import { config } from "../config.js";
import { logger } from "../lib/logger.js";

export interface ValidatedKey {
  keyId: string;
  userId: string;
  userName: string;
  userEmail: string;
  plan: string;
  subscriptionStatus: string;
  enabled: boolean;
  rateLimitMax: number;
  rateLimitTimeWindow: number;
  remaining: number | null;
  expiresAt: Date | null;
}

interface CacheEntry {
  value: ValidatedKey;
  expiresAt: number;
}

const cache = new Map<string, CacheEntry>();

function hashKey(rawKey: string): string {
  return createHash("sha256").update(rawKey).digest("base64url");
}

function getCached(keyHash: string): ValidatedKey | null {
  const entry = cache.get(keyHash);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cache.delete(keyHash);
    return null;
  }
  return entry.value;
}

function setCache(keyHash: string, value: ValidatedKey): void {
  cache.set(keyHash, {
    value,
    expiresAt: Date.now() + config.apiKeyCacheTtl,
  });
}

export function invalidateCache(keyHash?: string): void {
  if (keyHash) {
    cache.delete(keyHash);
  } else {
    cache.clear();
  }
}

export async function validateApiKey(rawKey: string): Promise<ValidatedKey | null> {
  if (!rawKey || !rawKey.startsWith("neiron")) {
    return null;
  }

  const keyHash = hashKey(rawKey);

  // Check cache first
  const cached = getCached(keyHash);
  if (cached) return cached;

  try {
    // Find key in DB by hash
    const apiKey = await prisma.apikey.findFirst({
      where: { key: keyHash },
      include: {
        user: {
          include: {
            subscription: true,
          },
        },
      },
    });

    if (!apiKey) {
      logger.debug("API key not found");
      return null;
    }

    if (!apiKey.enabled) {
      logger.debug({ keyId: apiKey.id }, "API key is disabled");
      return null;
    }

    if (apiKey.expiresAt && apiKey.expiresAt < new Date()) {
      logger.debug({ keyId: apiKey.id }, "API key expired");
      return null;
    }

    const sub = apiKey.user.subscription;
    if (!sub || !["trial", "active"].includes(sub.status)) {
      logger.debug({ keyId: apiKey.id, status: sub?.status }, "No active subscription");
      return null;
    }

    // Check and refill rate limit quota
    if (apiKey.refillInterval && apiKey.refillAmount && apiKey.lastRefillAt) {
      const msSinceRefill = Date.now() - apiKey.lastRefillAt.getTime();
      if (msSinceRefill >= apiKey.refillInterval) {
        await prisma.apikey.update({
          where: { id: apiKey.id },
          data: {
            remaining: apiKey.refillAmount,
            lastRefillAt: new Date(),
            requestCount: 0,
          },
        });
        apiKey.remaining = apiKey.refillAmount;
        apiKey.requestCount = 0;
      }
    }

    // Check remaining quota
    if (apiKey.remaining !== null && apiKey.remaining <= 0) {
      logger.debug({ keyId: apiKey.id }, "API key quota exhausted");
      return null;
    }

    const validated: ValidatedKey = {
      keyId: apiKey.id,
      userId: apiKey.user.id,
      userName: apiKey.user.name,
      userEmail: apiKey.user.email,
      plan: sub.planId,
      subscriptionStatus: sub.status,
      enabled: apiKey.enabled,
      rateLimitMax: apiKey.rateLimitMax ?? config.defaultRateLimitMax,
      rateLimitTimeWindow: apiKey.rateLimitTimeWindow ?? config.defaultRateLimitWindow,
      remaining: apiKey.remaining,
      expiresAt: apiKey.expiresAt,
    };

    setCache(keyHash, validated);

    // Update last request time and decrement remaining
    await prisma.apikey.update({
      where: { id: apiKey.id },
      data: {
        lastRequest: new Date(),
        requestCount: { increment: 1 },
        ...(apiKey.remaining !== null ? { remaining: { decrement: 1 } } : {}),
      },
    });

    return validated;
  } catch (err) {
    logger.error({ err }, "Error validating API key");
    return null;
  }
}

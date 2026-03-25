import { randomBytes } from "node:crypto";
import { prisma } from "../lib/prisma.js";
import { logger } from "../lib/logger.js";
import type { StorageProvider, StorageAdapter, StorageLink } from "./types.js";
import { YandexDiskAdapter } from "./yandex-disk.js";
import { GoogleDriveAdapter } from "./google-drive.js";

const adapters: Record<StorageProvider, StorageAdapter> = {
  "yandex-disk": new YandexDiskAdapter(),
  "google-drive": new GoogleDriveAdapter(),
};

function getAdapter(provider: StorageProvider): StorageAdapter {
  const adapter = adapters[provider];
  if (!adapter) throw new Error(`Unknown storage provider: ${provider}`);
  return adapter;
}

function rowToLink(row: any): StorageLink {
  return {
    id: row.id,
    userId: row.user_id,
    provider: row.provider as StorageProvider,
    accessToken: row.access_token,
    refreshToken: row.refresh_token,
    expiresAt: row.expires_at ? new Date(row.expires_at) : null,
    rootFolder: row.root_folder,
    syncEnabled: row.sync_enabled,
    lastSync: row.last_sync ? new Date(row.last_sync) : null,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  };
}

// Pending OAuth states: state -> { userId, provider, expiresAt }
const pendingStates = new Map<string, { userId: string; provider: StorageProvider; expiresAt: number }>();

export class StorageManager {
  getAuthUrl(userId: string, provider: StorageProvider): string {
    const adapter = getAdapter(provider);
    const state = randomBytes(24).toString("hex");
    pendingStates.set(state, { userId, provider, expiresAt: Date.now() + 600_000 }); // 10min
    return adapter.getAuthUrl(state);
  }

  async handleOAuthCallback(state: string, code: string): Promise<StorageLink> {
    const pending = pendingStates.get(state);
    if (!pending || pending.expiresAt < Date.now()) {
      throw new Error("Invalid or expired OAuth state");
    }
    pendingStates.delete(state);

    const adapter = getAdapter(pending.provider);
    const tokens = await adapter.exchangeCode(code);

    const id = randomBytes(12).toString("hex");
    const expiresAt = new Date(Date.now() + tokens.expiresIn * 1000);

    // Upsert: if user already has this provider, update tokens
    const existing = await prisma.$queryRaw<any[]>`
      SELECT id FROM user_storage WHERE user_id = ${pending.userId} AND provider = ${pending.provider}
    `;

    if (existing.length > 0) {
      await prisma.$executeRaw`
        UPDATE user_storage
        SET access_token = ${tokens.accessToken},
            refresh_token = ${tokens.refreshToken},
            expires_at = ${expiresAt},
            updated_at = now()
        WHERE user_id = ${pending.userId} AND provider = ${pending.provider}
      `;
      logger.info({ userId: pending.userId, provider: pending.provider }, "Storage tokens updated");
    } else {
      await prisma.$executeRaw`
        INSERT INTO user_storage (id, user_id, provider, access_token, refresh_token, expires_at, sync_enabled, created_at, updated_at)
        VALUES (${id}, ${pending.userId}, ${pending.provider}, ${tokens.accessToken}, ${tokens.refreshToken}, ${expiresAt}, true, now(), now())
      `;
      logger.info({ userId: pending.userId, provider: pending.provider }, "Storage linked");
    }

    return this.getLink(pending.userId, pending.provider) as Promise<StorageLink>;
  }

  async getLink(userId: string, provider: StorageProvider): Promise<StorageLink | null> {
    const rows = await prisma.$queryRaw<any[]>`
      SELECT * FROM user_storage WHERE user_id = ${userId} AND provider = ${provider}
    `;
    return rows[0] ? rowToLink(rows[0]) : null;
  }

  async listLinks(userId: string): Promise<StorageLink[]> {
    const rows = await prisma.$queryRaw<any[]>`
      SELECT * FROM user_storage WHERE user_id = ${userId}
    `;
    return rows.map(rowToLink);
  }

  async removeLink(userId: string, provider: StorageProvider): Promise<void> {
    await prisma.$executeRaw`
      DELETE FROM user_storage WHERE user_id = ${userId} AND provider = ${provider}
    `;
    logger.info({ userId, provider }, "Storage unlinked");
  }

  async ensureValidToken(link: StorageLink): Promise<string> {
    // If token hasn't expired yet, return it
    if (link.expiresAt && link.expiresAt.getTime() > Date.now() + 60_000) {
      return link.accessToken;
    }

    // Token expired or about to expire — refresh
    const adapter = getAdapter(link.provider);
    const tokens = await adapter.refreshTokens(link.refreshToken);
    const expiresAt = new Date(Date.now() + tokens.expiresIn * 1000);

    await prisma.$executeRaw`
      UPDATE user_storage
      SET access_token = ${tokens.accessToken},
          refresh_token = ${tokens.refreshToken},
          expires_at = ${expiresAt},
          updated_at = now()
      WHERE id = ${link.id}
    `;

    return tokens.accessToken;
  }

  async listFiles(userId: string, provider: StorageProvider, path: string) {
    const link = await this.getLink(userId, provider);
    if (!link) throw new Error("Storage not linked");

    const accessToken = await this.ensureValidToken(link);
    const adapter = getAdapter(provider);
    return adapter.listFiles(accessToken, path);
  }

  async getQuota(userId: string, provider: StorageProvider) {
    const link = await this.getLink(userId, provider);
    if (!link) throw new Error("Storage not linked");

    const accessToken = await this.ensureValidToken(link);
    const adapter = getAdapter(provider);
    return adapter.getQuota(accessToken);
  }

  async downloadFile(userId: string, provider: StorageProvider, path: string) {
    const link = await this.getLink(userId, provider);
    if (!link) throw new Error("Storage not linked");

    const accessToken = await this.ensureValidToken(link);
    const adapter = getAdapter(provider);
    return adapter.downloadFile(accessToken, path);
  }

  async uploadFile(userId: string, provider: StorageProvider, path: string, data: Buffer, name: string) {
    const link = await this.getLink(userId, provider);
    if (!link) throw new Error("Storage not linked");

    const accessToken = await this.ensureValidToken(link);
    const adapter = getAdapter(provider);
    return adapter.uploadFile(accessToken, path, data, name);
  }

  // Cleanup expired states periodically
  cleanupExpiredStates(): void {
    const now = Date.now();
    for (const [key, val] of pendingStates) {
      if (val.expiresAt < now) pendingStates.delete(key);
    }
  }
}

export const storageManager = new StorageManager();

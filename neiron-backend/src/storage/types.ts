export type StorageProvider = "yandex-disk" | "google-drive";

export interface StorageLink {
  id: string;
  userId: string;
  provider: StorageProvider;
  accessToken: string;
  refreshToken: string;
  expiresAt: Date | null;
  rootFolder: string | null;
  syncEnabled: boolean;
  lastSync: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface StorageFileInfo {
  name: string;
  path: string;
  size: number;
  mimeType: string;
  isFolder: boolean;
  modifiedAt: string;
}

export interface StorageQuota {
  total: number;
  used: number;
  free: number;
}

export interface OAuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export interface StorageAdapter {
  provider: StorageProvider;
  getAuthUrl(state: string): string;
  exchangeCode(code: string): Promise<OAuthTokens>;
  refreshTokens(refreshToken: string): Promise<OAuthTokens>;
  listFiles(accessToken: string, path: string): Promise<StorageFileInfo[]>;
  getQuota(accessToken: string): Promise<StorageQuota>;
  downloadFile(accessToken: string, path: string): Promise<{ stream: ReadableStream; name: string; mimeType: string }>;
  uploadFile(accessToken: string, path: string, data: Buffer, name: string): Promise<StorageFileInfo>;
}

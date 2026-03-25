import type { StorageAdapter, OAuthTokens, StorageFileInfo, StorageQuota } from "./types.js";
import { config } from "../config.js";

const YANDEX_AUTH_URL = "https://oauth.yandex.ru/authorize";
const YANDEX_TOKEN_URL = "https://oauth.yandex.ru/token";
const YANDEX_API_URL = "https://cloud-api.yandex.net/v1/disk";

export class YandexDiskAdapter implements StorageAdapter {
  provider = "yandex-disk" as const;

  getAuthUrl(state: string): string {
    const params = new URLSearchParams({
      response_type: "code",
      client_id: config.yandexDiskClientId,
      redirect_uri: config.yandexDiskRedirectUri,
      state,
      force_confirm: "yes",
    });
    return `${YANDEX_AUTH_URL}?${params}`;
  }

  async exchangeCode(code: string): Promise<OAuthTokens> {
    const res = await fetch(YANDEX_TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        client_id: config.yandexDiskClientId,
        client_secret: config.yandexDiskClientSecret,
        redirect_uri: config.yandexDiskRedirectUri,
      }),
    });

    if (!res.ok) {
      const err = await res.text();
      throw new Error(`Yandex token exchange failed: ${err}`);
    }

    const data = await res.json();
    return {
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      expiresIn: data.expires_in || 31536000, // Yandex tokens are long-lived
    };
  }

  async refreshTokens(refreshToken: string): Promise<OAuthTokens> {
    const res = await fetch(YANDEX_TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: refreshToken,
        client_id: config.yandexDiskClientId,
        client_secret: config.yandexDiskClientSecret,
      }),
    });

    if (!res.ok) {
      throw new Error(`Yandex token refresh failed: ${res.status}`);
    }

    const data = await res.json();
    return {
      accessToken: data.access_token,
      refreshToken: data.refresh_token || refreshToken,
      expiresIn: data.expires_in || 31536000,
    };
  }

  async listFiles(accessToken: string, path: string): Promise<StorageFileInfo[]> {
    const params = new URLSearchParams({
      path: path || "disk:/",
      limit: "100",
      fields: "_embedded.items.name,_embedded.items.path,_embedded.items.size,_embedded.items.mime_type,_embedded.items.type,_embedded.items.modified",
    });

    const res = await fetch(`${YANDEX_API_URL}/resources?${params}`, {
      headers: { Authorization: `OAuth ${accessToken}` },
    });

    if (!res.ok) {
      throw new Error(`Yandex listFiles failed: ${res.status}`);
    }

    const data = await res.json();
    const items = data._embedded?.items || [];

    return items.map((item: any) => ({
      name: item.name,
      path: item.path,
      size: item.size || 0,
      mimeType: item.mime_type || "application/octet-stream",
      isFolder: item.type === "dir",
      modifiedAt: item.modified,
    }));
  }

  async getQuota(accessToken: string): Promise<StorageQuota> {
    const res = await fetch(`${YANDEX_API_URL}/`, {
      headers: { Authorization: `OAuth ${accessToken}` },
    });

    if (!res.ok) {
      throw new Error(`Yandex getQuota failed: ${res.status}`);
    }

    const data = await res.json();
    return {
      total: data.total_space || 0,
      used: data.used_space || 0,
      free: (data.total_space || 0) - (data.used_space || 0),
    };
  }

  async downloadFile(accessToken: string, path: string): Promise<{ stream: ReadableStream; name: string; mimeType: string }> {
    const params = new URLSearchParams({ path });
    const res = await fetch(`${YANDEX_API_URL}/resources/download?${params}`, {
      headers: { Authorization: `OAuth ${accessToken}` },
    });

    if (!res.ok) {
      throw new Error(`Yandex download link failed: ${res.status}`);
    }

    const data = await res.json();
    const downloadRes = await fetch(data.href);
    if (!downloadRes.ok || !downloadRes.body) {
      throw new Error(`Yandex download failed: ${downloadRes.status}`);
    }

    const name = path.split("/").pop() || "file";
    return {
      stream: downloadRes.body as ReadableStream,
      name,
      mimeType: downloadRes.headers.get("content-type") || "application/octet-stream",
    };
  }

  async uploadFile(accessToken: string, path: string, data: Buffer, name: string): Promise<StorageFileInfo> {
    const fullPath = path.endsWith("/") ? `${path}${name}` : `${path}/${name}`;
    const params = new URLSearchParams({ path: fullPath, overwrite: "true" });

    const linkRes = await fetch(`${YANDEX_API_URL}/resources/upload?${params}`, {
      headers: { Authorization: `OAuth ${accessToken}` },
    });

    if (!linkRes.ok) {
      throw new Error(`Yandex upload link failed: ${linkRes.status}`);
    }

    const linkData = await linkRes.json();
    const uploadRes = await fetch(linkData.href, {
      method: "PUT",
      body: new Uint8Array(data),
    });

    if (!uploadRes.ok) {
      throw new Error(`Yandex upload failed: ${uploadRes.status}`);
    }

    return {
      name,
      path: fullPath,
      size: data.length,
      mimeType: "application/octet-stream",
      isFolder: false,
      modifiedAt: new Date().toISOString(),
    };
  }
}

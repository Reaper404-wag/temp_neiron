import type { StorageAdapter, OAuthTokens, StorageFileInfo, StorageQuota } from "./types.js";
import { config } from "../config.js";

const GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GOOGLE_API_URL = "https://www.googleapis.com/drive/v3";

const SCOPES = [
  "https://www.googleapis.com/auth/drive.file",
  "https://www.googleapis.com/auth/drive.readonly",
].join(" ");

export class GoogleDriveAdapter implements StorageAdapter {
  provider = "google-drive" as const;

  getAuthUrl(state: string): string {
    const params = new URLSearchParams({
      response_type: "code",
      client_id: config.googleDriveClientId,
      redirect_uri: config.googleDriveRedirectUri,
      scope: SCOPES,
      state,
      access_type: "offline",
      prompt: "consent",
    });
    return `${GOOGLE_AUTH_URL}?${params}`;
  }

  async exchangeCode(code: string): Promise<OAuthTokens> {
    const res = await fetch(GOOGLE_TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        client_id: config.googleDriveClientId,
        client_secret: config.googleDriveClientSecret,
        redirect_uri: config.googleDriveRedirectUri,
      }),
    });

    if (!res.ok) {
      const err = await res.text();
      throw new Error(`Google token exchange failed: ${err}`);
    }

    const data = await res.json();
    return {
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      expiresIn: data.expires_in || 3600,
    };
  }

  async refreshTokens(refreshToken: string): Promise<OAuthTokens> {
    const res = await fetch(GOOGLE_TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: refreshToken,
        client_id: config.googleDriveClientId,
        client_secret: config.googleDriveClientSecret,
      }),
    });

    if (!res.ok) {
      throw new Error(`Google token refresh failed: ${res.status}`);
    }

    const data = await res.json();
    return {
      accessToken: data.access_token,
      refreshToken: data.refresh_token || refreshToken,
      expiresIn: data.expires_in || 3600,
    };
  }

  async listFiles(accessToken: string, folderId: string): Promise<StorageFileInfo[]> {
    const q = folderId && folderId !== "root"
      ? `'${folderId}' in parents and trashed = false`
      : `'root' in parents and trashed = false`;

    const params = new URLSearchParams({
      q,
      fields: "files(id,name,size,mimeType,modifiedTime)",
      pageSize: "100",
      orderBy: "folder,name",
    });

    const res = await fetch(`${GOOGLE_API_URL}/files?${params}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!res.ok) {
      throw new Error(`Google listFiles failed: ${res.status}`);
    }

    const data = await res.json();
    return (data.files || []).map((file: any) => ({
      name: file.name,
      path: file.id,
      size: parseInt(file.size || "0", 10),
      mimeType: file.mimeType || "application/octet-stream",
      isFolder: file.mimeType === "application/vnd.google-apps.folder",
      modifiedAt: file.modifiedTime,
    }));
  }

  async getQuota(accessToken: string): Promise<StorageQuota> {
    const res = await fetch(`${GOOGLE_API_URL}/about?fields=storageQuota`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!res.ok) {
      throw new Error(`Google getQuota failed: ${res.status}`);
    }

    const data = await res.json();
    const quota = data.storageQuota || {};
    const total = parseInt(quota.limit || "0", 10);
    const used = parseInt(quota.usage || "0", 10);
    return { total, used, free: total - used };
  }

  async downloadFile(accessToken: string, fileId: string): Promise<{ stream: ReadableStream; name: string; mimeType: string }> {
    // Get file metadata first
    const metaRes = await fetch(`${GOOGLE_API_URL}/files/${fileId}?fields=name,mimeType`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!metaRes.ok) {
      throw new Error(`Google file metadata failed: ${metaRes.status}`);
    }

    const meta = await metaRes.json();

    const res = await fetch(`${GOOGLE_API_URL}/files/${fileId}?alt=media`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!res.ok || !res.body) {
      throw new Error(`Google download failed: ${res.status}`);
    }

    return {
      stream: res.body as ReadableStream,
      name: meta.name,
      mimeType: meta.mimeType || "application/octet-stream",
    };
  }

  async uploadFile(accessToken: string, folderId: string, data: Buffer, name: string): Promise<StorageFileInfo> {
    const metadata = {
      name,
      parents: folderId && folderId !== "root" ? [folderId] : undefined,
    };

    const boundary = "neiron_upload_boundary";
    const body = [
      `--${boundary}`,
      "Content-Type: application/json; charset=UTF-8",
      "",
      JSON.stringify(metadata),
      `--${boundary}`,
      "Content-Type: application/octet-stream",
      "",
    ].join("\r\n");

    const bodyBuffer = Buffer.concat([
      Buffer.from(body + "\r\n"),
      data,
      Buffer.from(`\r\n--${boundary}--`),
    ]);

    const res = await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,size,mimeType,modifiedTime", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": `multipart/related; boundary=${boundary}`,
      },
      body: new Uint8Array(bodyBuffer),
    });

    if (!res.ok) {
      throw new Error(`Google upload failed: ${res.status}`);
    }

    const file = await res.json();
    return {
      name: file.name,
      path: file.id,
      size: parseInt(file.size || "0", 10),
      mimeType: file.mimeType,
      isFolder: false,
      modifiedAt: file.modifiedTime,
    };
  }
}

export const DEFAULT_ACCOUNT_ID = "default";
export function normalizeAccountId(id: string | undefined | null): string { return id?.trim() || DEFAULT_ACCOUNT_ID; }
export function normalizeOptionalAccountId(id: string | undefined | null): string | null { return id?.trim() || null; }

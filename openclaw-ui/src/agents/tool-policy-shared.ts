export const TOOL_GROUPS: Record<string, string[]> = {};
export function normalizeToolName(name: string): string { return name?.trim()?.toLowerCase() || ""; }
export function expandToolGroups(ids: string[]): string[] { return ids; }
export function resolveToolProfilePolicy(profile: string | null): any { return {}; }

export { getSubagentDepth, isCronSessionKey, isAcpSessionKey, isSubagentSessionKey, parseAgentSessionKey, type ParsedAgentSessionKey, } from "../sessions/session-key-utils.js";
export { DEFAULT_ACCOUNT_ID, normalizeAccountId, normalizeOptionalAccountId, } from "./account-id.js";
export const DEFAULT_AGENT_ID = "main";
export const DEFAULT_MAIN_KEY = "main";
export type SessionKeyShape = "missing" | "agent" | "legacy_or_alias" | "malformed_agent"
export function scopedHeartbeatWakeOptions<T extends object>(sessionKey: string, wakeOptions: T): T | (T & {
    sessionKey: string;
});
export function normalizeMainKey(value: string | undefined | null): string { return {} as any; }
export function toAgentRequestSessionKey(storeKey: string | undefined | null): string | undefined { return {} as any; }
export function toAgentStoreSessionKey(params: {
    agentId: string;
    requestKey: string | undefined | null;
    mainKey?: string | undefined;
}): string { return {} as any; }
export function resolveAgentIdFromSessionKey(sessionKey: string | undefined | null): string { return {} as any; }
export function classifySessionKeyShape(sessionKey: string | undefined | null): SessionKeyShape { return {} as any; }
export function normalizeAgentId(value: string | undefined | null): string { return {} as any; }
export function isValidAgentId(value: string | undefined | null): boolean { return {} as any; }
export function sanitizeAgentId(value: string | undefined | null): string { return {} as any; }
export function buildAgentMainSessionKey(params: {
    agentId: string;
    mainKey?: string | undefined;
}): string { return {} as any; }
export function buildAgentPeerSessionKey(params: {
    agentId: string;
    mainKey?: string | undefined;
    channel: string;
    accountId?: string | null;
    peerKind?: ChatType | null;
    peerId?: string | null;
    identityLinks?: Record<string, string[]>;
    /** DM session scope. */
    dmScope?: "main" | "per-peer" | "per-channel-peer" | "per-account-channel-peer";
}): string { return {} as any; }
export function buildGroupHistoryKey(params: {
    channel: string;
    accountId?: string | null;
    peerKind: "group" | "channel";
    peerId: string;
}): string { return {} as any; }
export function resolveThreadSessionKeys(params: {
    baseSessionKey: string;
    threadId?: string | null;
    parentSessionKey?: string;
    useSuffix?: boolean;
    normalizeThreadId?: (threadId: string) => string;
}): {
    sessionKey: string;
    parentSessionKey?: string;
};
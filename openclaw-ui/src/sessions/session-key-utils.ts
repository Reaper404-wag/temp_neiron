export type ParsedAgentSessionKey = {
  agentId: string;
  rest: string;
};

export type SessionKeyChatType = "direct" | "group" | "channel" | "unknown";

export function parseAgentSessionKey(sessionKey: string | undefined | null): ParsedAgentSessionKey | null {
  if (!sessionKey) return null;
  const parts = sessionKey.split(":");
  if (parts.length < 2) return null;
  const prefix = parts[0]?.toLowerCase();
  if (prefix !== "agent") return null;
  const agentId = parts[1]?.toLowerCase() || "";
  const rest = parts.slice(2).join(":").toLowerCase();
  return { agentId, rest };
}

export function deriveSessionChatType(sessionKey: string | undefined | null): SessionKeyChatType {
  if (!sessionKey) return "unknown";
  const lower = sessionKey.toLowerCase();
  if (lower.includes(":direct:") || lower.endsWith(":main")) return "direct";
  if (lower.includes(":group:")) return "group";
  if (lower.includes(":channel:")) return "channel";
  return "unknown";
}

export function isCronRunSessionKey(sessionKey: string | undefined | null): boolean {
  return !!sessionKey && sessionKey.toLowerCase().includes(":cron-run:");
}

export function isCronSessionKey(sessionKey: string | undefined | null): boolean {
  return !!sessionKey && sessionKey.toLowerCase().includes(":cron:");
}

export function isSubagentSessionKey(sessionKey: string | undefined | null): boolean {
  return !!sessionKey && sessionKey.toLowerCase().includes(":subagent:");
}

export function getSubagentDepth(sessionKey: string | undefined | null): number {
  if (!sessionKey) return 0;
  return (sessionKey.toLowerCase().match(/:subagent:/g) || []).length;
}

export function isAcpSessionKey(sessionKey: string | undefined | null): boolean {
  return !!sessionKey && sessionKey.toLowerCase().includes(":acp:");
}

export function resolveThreadParentSessionKey(sessionKey: string | undefined | null): string | null {
  if (!sessionKey) return null;
  const parts = sessionKey.split(":");
  if (parts.length <= 3) return null;
  return parts.slice(0, -1).join(":");
}

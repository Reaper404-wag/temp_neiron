
export type SessionUsageEntry = {
  sessionKey: string;
  model: string;
  provider: string;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  cost: number;
  toolCalls: Array<{tool: string; count: number}>;
  errors: Array<{error: string; count: number}>;
  startedAt: number;
  endedAt: number;
};
export type SessionsUsageResult = {
  sessions: SessionUsageEntry[];
  totalInputTokens: number;
  totalOutputTokens: number;
  totalCost: number;
};

export type ToolId = string;
export type ToolGroup = { id: string; tools: string[] };
export type ToolProfileOption = { id: string; label: string; description?: string };
export type ToolsCatalogResult = {
  tools: Array<{ id: string; name: string; group?: string; description?: string }>;
  groups: ToolGroup[];
  profiles: ToolProfileOption[];
};

export const CORE_TOOL_GROUPS: Record<string, string[]> = {
  "group:openclaw": [],
};

export const PROFILE_OPTIONS = [
  { id: "minimal", label: "Minimal", description: "Basic tools only" },
  { id: "standard", label: "Standard", description: "Common tools" },
  { id: "full", label: "Full", description: "All tools" },
] as const;

export function normalizeToolName(name: string): string {
  return name?.trim()?.toLowerCase() || "";
}

export function listCoreToolSections(): Array<{group: string; tools: string[]}> {
  return Object.entries(CORE_TOOL_GROUPS).map(([group, tools]) => ({ group, tools }));
}

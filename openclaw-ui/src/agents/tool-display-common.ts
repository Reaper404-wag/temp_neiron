export type ToolDisplaySpec = {
  name: string;
  verb?: string;
  detail?: string;
  title?: string;
};

export function defaultTitle(toolName: string): string {
  return toolName.replace(/[_-]/g, " ").replace(/\b\w/g, c => c.toUpperCase());
}

export function formatToolDetailText(detail: string | undefined): string {
  return detail || "";
}

export function normalizeToolName(name: string): string {
  return name?.trim()?.toLowerCase() || "";
}

export function resolveToolVerbAndDetailForArgs(
  toolName: string,
  args: Record<string, unknown>
): { verb: string; detail: string } {
  return { verb: "used", detail: toolName };
}

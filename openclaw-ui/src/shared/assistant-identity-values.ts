/**
 * Coerce an identity value: trim, enforce max length, return null if empty.
 */
export function coerceIdentityValue(
  value: string | undefined | null,
  maxLength: number,
): string | null {
  if (value == null) return null;
  const trimmed = typeof value === "string" ? value.trim() : "";
  if (!trimmed) return null;
  return trimmed.length > maxLength ? trimmed.slice(0, maxLength) : trimmed;
}

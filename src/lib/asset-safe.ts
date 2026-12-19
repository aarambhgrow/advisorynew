const STORAGE_KEYS = new Set(["localPath", "r2Key"]);

export function stripStoragePaths<T>(value: T): T {
  if (Array.isArray(value)) return value.map((item) => stripStoragePaths(item)) as T;
  if (!value || typeof value !== "object") return value;
  if (value instanceof Date) return value;
  const copy: Record<string, unknown> = {};
  for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
    if (STORAGE_KEYS.has(key)) continue;
    copy[key] = stripStoragePaths(nested);
  }
  return copy as T;
}

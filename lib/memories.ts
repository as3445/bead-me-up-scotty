/**
 * `bd remember` memories — durable notes that bd injects at prime time, so they
 * reach every agent session without anyone loading them by hand. They live only
 * in the CLI otherwise, which makes them invisible to anyone working in the UI.
 */
export interface Memory {
  key: string;
  content: string;
}

/**
 * Keys `bd memories --json` returns that are metadata, not memories. bd stores
 * them in the same map, so they must be filtered or they render as entries.
 */
const RESERVED = new Set(["schema_version"]);

/**
 * Normalise `bd memories --json` (a flat key -> content object) into a sorted
 * list. Non-string values are dropped rather than coerced: a future bd version
 * adding a structured key should show nothing rather than "[object Object]".
 */
export function parseMemories(raw: Record<string, unknown>): Memory[] {
  return Object.entries(raw ?? {})
    .filter(([k, v]) => !RESERVED.has(k) && typeof v === "string")
    .map(([key, content]) => ({ key, content: content as string }))
    .sort((a, b) => a.key.toLowerCase().localeCompare(b.key.toLowerCase()));
}

/** Free-text match over key and content. An empty query matches everything. */
export function matchesMemoryQuery(m: Memory, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return m.key.toLowerCase().includes(q) || m.content.toLowerCase().includes(q);
}

import { describe, expect, it } from "vitest";
import { matchesMemoryQuery, parseMemories } from "./memories";

describe("parseMemories", () => {
  it("turns the key/content map into a sorted list", () => {
    const got = parseMemories({ zebra: "z", apple: "a" });
    expect(got).toEqual([
      { key: "apple", content: "a" },
      { key: "zebra", content: "z" },
    ]);
  });

  it("drops schema_version, which bd includes but is not a memory", () => {
    const got = parseMemories({ schema_version: "3", real: "content" });
    expect(got.map((m) => m.key)).toEqual(["real"]);
  });

  it("drops non-string values rather than rendering [object Object]", () => {
    const got = parseMemories({ ok: "yes", weird: { nested: true } as unknown as string });
    expect(got.map((m) => m.key)).toEqual(["ok"]);
  });

  it("keeps a memory whose content is empty", () => {
    expect(parseMemories({ blank: "" })).toEqual([{ key: "blank", content: "" }]);
  });

  it("is empty for an empty map", () => {
    expect(parseMemories({})).toEqual([]);
  });

  it("sorts case-insensitively so Zebra does not lead apple", () => {
    expect(parseMemories({ Zebra: "z", apple: "a" }).map((m) => m.key)).toEqual([
      "apple",
      "Zebra",
    ]);
  });
});

describe("matchesMemoryQuery", () => {
  const m = { key: "abs-api-log-triage", content: "ALWAYS exclude health checks" };

  it("matches on key", () => {
    expect(matchesMemoryQuery(m, "triage")).toBe(true);
  });

  it("matches on content", () => {
    expect(matchesMemoryQuery(m, "health checks")).toBe(true);
  });

  it("is case insensitive", () => {
    expect(matchesMemoryQuery(m, "ALWAYS")).toBe(true);
    expect(matchesMemoryQuery(m, "always")).toBe(true);
  });

  it("ignores surrounding whitespace", () => {
    expect(matchesMemoryQuery(m, "  triage  ")).toBe(true);
  });

  it("matches everything for an empty query", () => {
    expect(matchesMemoryQuery(m, "")).toBe(true);
    expect(matchesMemoryQuery(m, "   ")).toBe(true);
  });

  it("does not match unrelated text", () => {
    expect(matchesMemoryQuery(m, "snowflake")).toBe(false);
  });
});

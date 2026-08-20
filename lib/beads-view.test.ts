import { describe, expect, it } from "vitest";
import { ancestorIds, makeIndex, parentOf } from "./beads-view";
import { bead, tree } from "./test-fixtures";

const idx = (bs = tree()) => makeIndex(bs);

describe("ancestorIds", () => {
  it("walks the parent-child chain to the root, nearest first", () => {
    const beads = tree();
    const b = beads.find((x) => x.id === "e1.2.17.1")!;
    expect(ancestorIds(b, makeIndex(beads))).toEqual(["e1.2.17", "e1.2", "e1"]);
  });

  it("excludes the bead itself", () => {
    const beads = tree();
    const b = beads.find((x) => x.id === "e1.2")!;
    expect(ancestorIds(b, makeIndex(beads))).not.toContain("e1.2");
  });

  it("returns [] for a bead with no parent edge", () => {
    const beads = tree();
    const b = beads.find((x) => x.id === "orphan")!;
    expect(ancestorIds(b, makeIndex(beads))).toEqual([]);
  });

  /**
   * REGRESSION. ancestorIds originally walked `bead.parent`, which is always
   * undefined on board/list data because `bd export --json` omits the field and
   * expresses hierarchy only as edges. The epic filter therefore matched
   * nothing. A `parent` field with no corresponding edge must be ignored.
   */
  it("ignores a bare `parent` field with no parent-child edge", () => {
    const child = { ...bead("c1"), parent: "e1" };
    const beads = [bead("e1", { type: "epic" }), child];
    expect(ancestorIds(child, makeIndex(beads))).toEqual([]);
  });

  it("resolves via the edge even when the `parent` field is absent", () => {
    const child = bead("c1", { parent: "e1" });
    expect(child.parent).toBeNull(); // fixture is export-faithful
    expect(ancestorIds(child, makeIndex([bead("e1", { type: "epic" }), child]))).toEqual(["e1"]);
  });

  it("terminates on a cycle instead of spinning forever", () => {
    const a = bead("a", { parent: "b" });
    const b = bead("b", { parent: "a" });
    // Only "b": the walk stops when it comes back round to the starting bead,
    // which is seeded into the visited set so that self is never an ancestor.
    expect(ancestorIds(a, makeIndex([a, b]))).toEqual(["b"]);
  });

  it("terminates on a self-parent", () => {
    const a = bead("a", { parent: "a" });
    expect(ancestorIds(a, makeIndex([a]))).toEqual([]);
  });

  it("stops when an ancestor is missing from the index", () => {
    const child = bead("c1", { parent: "gone" });
    expect(ancestorIds(child, makeIndex([child]))).toEqual([]);
  });

  it("ignores non-parent-child edges", () => {
    const b = bead("c1", { blocks: ["other"] });
    expect(ancestorIds(b, makeIndex([b, bead("other")]))).toEqual([]);
  });
});

describe("parentOf", () => {
  it("resolves the immediate parent from the edge", () => {
    const beads = tree();
    const b = beads.find((x) => x.id === "e1.2.17")!;
    expect(parentOf(b, idx(beads))?.id).toBe("e1.2");
  });

  it("is null when the parent bead is not loaded", () => {
    const child = bead("c1", { parent: "gone" });
    expect(parentOf(child, makeIndex([child]))).toBeNull();
  });
});

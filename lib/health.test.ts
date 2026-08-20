import { describe, expect, it } from "vitest";
import { structuralFindings } from "./health";
import { bead } from "./test-fixtures";

const kinds = (bs: Parameters<typeof structuralFindings>[0]) =>
  structuralFindings(bs).map((f) => `${f.kind}:${f.id}`);

describe("childless epic", () => {
  it("flags an epic with no children", () => {
    expect(kinds([bead("e", { type: "epic" })])).toEqual(["childless-epic:e"]);
  });

  it("does not flag an epic that has children", () => {
    const bs = [bead("e", { type: "epic" }), bead("t", { parent: "e" })];
    expect(kinds(bs)).toEqual([]);
  });

  it("counts a sub-epic as a child", () => {
    const bs = [bead("e", { type: "epic" }), bead("e.1", { type: "epic", parent: "e" })];
    expect(kinds(bs)).toEqual(["childless-epic:e.1"]);
  });

  it("ignores non-parent-child edges when deciding childlessness", () => {
    const bs = [bead("e", { type: "epic" }), bead("t", { blocks: ["e"] })];
    expect(kinds(bs)).toEqual(["childless-epic:e"]);
  });
});

describe("type/title mismatch", () => {
  it("flags a bead titled [epic] that is not typed epic", () => {
    // The real case: abs-nfe was titled "[epic] REVIEW QUEUE" but typed task,
    // so `bd swarm validate` refused it outright.
    const bs = [bead("x", { title: "[epic] REVIEW QUEUE", parent: undefined })];
    expect(kinds(bs)).toEqual(["type-title-mismatch:x"]);
  });

  it("is case insensitive and tolerates leading space", () => {
    expect(kinds([bead("x", { title: "  [EPIC] thing" })])).toEqual(["type-title-mismatch:x"]);
  });

  it("does not flag a correctly typed epic", () => {
    const bs = [bead("e", { type: "epic", title: "[epic] real" }), bead("t", { parent: "e" })];
    expect(kinds(bs)).toEqual([]);
  });

  it("does not flag a title merely mentioning epics", () => {
    expect(kinds([bead("x", { title: "port the epic list page" })])).toEqual([]);
  });
});

describe("dangling dependency", () => {
  it("flags a dependency pointing at a bead that does not exist", () => {
    expect(kinds([bead("t", { parent: "ghost" })])).toEqual(["dangling-dep:t"]);
  });

  it("does not flag a resolvable dependency", () => {
    const bs = [bead("e", { type: "epic" }), bead("t", { parent: "e" })];
    expect(kinds(bs)).toEqual([]);
  });

  it("names the missing id in the detail", () => {
    const f = structuralFindings([bead("t", { parent: "ghost" })])[0];
    expect(f.detail).toContain("ghost");
  });
});

describe("overall", () => {
  it("returns nothing for a healthy set", () => {
    const bs = [bead("e", { type: "epic" }), bead("t", { parent: "e" })];
    expect(structuralFindings(bs)).toEqual([]);
  });

  it("reports several findings for one bead independently", () => {
    const bs = [bead("x", { title: "[epic] mislabelled", parent: "ghost" })];
    expect(kinds(bs).sort()).toEqual(["dangling-dep:x", "type-title-mismatch:x"]);
  });
});

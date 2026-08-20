import { describe, expect, it } from "vitest";
import { makeIndex } from "./beads-view";
import {
  UNASSIGNED,
  activeFilterCount,
  assigneeOptionsFrom,
  emptyFilters,
  epicOptionsFrom,
  matchesFilters,
  type Filters,
} from "./filters";
import { bead, tree } from "./test-fixtures";

const NO_HUMANS: string[] = [];
const f = (patch: Partial<Filters> = {}): Filters => ({ ...emptyFilters, ...patch });

/** Ids matching `filters`, in fixture order. */
function matching(beads = tree(), filters: Filters): string[] {
  const index = makeIndex(beads);
  return beads.filter((b) => matchesFilters(b, filters, NO_HUMANS, index)).map((b) => b.id);
}

describe("epic facet", () => {
  it("matches descendants at any depth, not just direct children", () => {
    expect(matching(tree(), f({ epic: ["e1"] }))).toEqual([
      "e1",
      "e1.2",
      "e1.2.17",
      "e1.2.17.1",
      "e1.9",
    ]);
  });

  it("scopes to the selected sub-epic", () => {
    expect(matching(tree(), f({ epic: ["e1.2.17"] }))).toEqual(["e1.2.17", "e1.2.17.1"]);
  });

  it("includes the selected epic itself", () => {
    expect(matching(tree(), f({ epic: ["e1.2"] }))).toContain("e1.2");
  });

  it("excludes beads outside the subtree", () => {
    expect(matching(tree(), f({ epic: ["e1.2"] }))).not.toContain("orphan");
  });

  it("ORs within the facet when several epics are selected", () => {
    const got = matching(tree(), f({ epic: ["e1.2.17", "e1.9"] }));
    expect(got).toEqual(["e1.2.17", "e1.2.17.1", "e1.9"]);
  });

  it("matches nothing for an epic id that is not present", () => {
    expect(matching(tree(), f({ epic: ["nope"] }))).toEqual([]);
  });

  it("is inert when empty", () => {
    expect(matching(tree(), f({ epic: [] })).length).toBe(tree().length);
  });
});

describe("assignee facet", () => {
  const beads = () => [
    bead("a", { assignee: "Ankur Saxena" }),
    bead("b", { assignee: "" }),
    bead("c", { assignee: "   " }),
    bead("d", { assignee: "claude-opus-5" }),
  ];

  it("matches a named assignee", () => {
    expect(matching(beads(), f({ assignee: ["Ankur Saxena"] }))).toEqual(["a"]);
  });

  it("treats empty and whitespace-only as unassigned", () => {
    expect(matching(beads(), f({ assignee: [UNASSIGNED] }))).toEqual(["b", "c"]);
  });

  it("ORs a named assignee with unassigned", () => {
    expect(matching(beads(), f({ assignee: ["claude-opus-5", UNASSIGNED] }))).toEqual([
      "b",
      "c",
      "d",
    ]);
  });
});

describe("facet composition", () => {
  it("ANDs across facets", () => {
    const beads = [
      bead("e", { type: "epic" }),
      bead("x", { parent: "e", assignee: "Ankur Saxena" }),
      bead("y", { parent: "e", assignee: "" }),
      bead("z", { assignee: "Ankur Saxena" }),
    ];
    expect(matching(beads, f({ epic: ["e"], assignee: ["Ankur Saxena"] }))).toEqual(["x"]);
  });

  it("ANDs the epic facet with status", () => {
    const beads = [
      bead("e", { type: "epic" }),
      bead("x", { parent: "e", status: "open" }),
      bead("y", { parent: "e", status: "closed" }),
    ];
    expect(matching(beads, f({ epic: ["e"], status: ["closed"] }))).toEqual(["y"]);
  });
});

describe("option builders", () => {
  it("epicOptionsFrom returns only epics, shallowest first", () => {
    expect(epicOptionsFrom(tree()).map((o) => o.value)).toEqual(["e1", "e1.2", "e1.2.17"]);
  });

  it("epicOptionsFrom labels with the title, not the id", () => {
    expect(epicOptionsFrom(tree())[0].label).toBe("Umbrella");
  });

  it("assigneeOptionsFrom leads with Unassigned when any are unassigned", () => {
    const got = assigneeOptionsFrom([bead("a", { assignee: "Zoe" }), bead("b")]);
    expect(got.map((o) => o.value)).toEqual([UNASSIGNED, "Zoe"]);
    expect(got[0].label).toBe("Unassigned");
  });

  it("assigneeOptionsFrom omits Unassigned when everything is assigned", () => {
    const got = assigneeOptionsFrom([bead("a", { assignee: "Zoe" }), bead("b", { assignee: "Al" })]);
    expect(got.map((o) => o.value)).toEqual(["Al", "Zoe"]);
  });

  it("assigneeOptionsFrom dedupes", () => {
    const got = assigneeOptionsFrom([bead("a", { assignee: "Zoe" }), bead("b", { assignee: "Zoe" })]);
    expect(got.map((o) => o.value)).toEqual(["Zoe"]);
  });
});

describe("activeFilterCount", () => {
  it("counts the epic and assignee facets", () => {
    expect(activeFilterCount(f({ epic: ["e1"], assignee: [UNASSIGNED] }))).toBe(2);
  });

  it("is zero for empty filters", () => {
    expect(activeFilterCount(emptyFilters)).toBe(0);
  });
});

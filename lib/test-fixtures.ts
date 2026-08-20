import type { Bead, Dependency } from "./schema";

/**
 * Bead builder for unit tests, faithful to `bd export --json` — which is what
 * `list()` actually runs, and therefore the only shape the board and list views
 * ever see.
 *
 * CRITICAL: `parent` is always null here, and hierarchy is expressed ONLY as a
 * parent-child dependency edge. Export omits the field entirely. `demo-data.ts`
 * sets both, which is more permissive than production data and will hide any
 * bug that reads `bead.parent` — one such bug shipped. Do not "helpfully"
 * populate the field in fixtures.
 */
export function bead(
  id: string,
  opts: {
    parent?: string;
    type?: string;
    status?: string;
    priority?: number;
    assignee?: string;
    labels?: string[];
    createdBy?: string;
    title?: string;
    blocks?: string[];
  } = {},
): Bead {
  const dependencies: Dependency[] = [];
  if (opts.parent) {
    dependencies.push({ issue_id: id, depends_on_id: opts.parent, type: "parent-child" });
  }
  for (const t of opts.blocks ?? []) {
    dependencies.push({ issue_id: id, depends_on_id: t, type: "blocks" });
  }
  return {
    id,
    title: opts.title ?? id,
    issue_type: opts.type ?? "task",
    status: opts.status ?? "open",
    priority: opts.priority ?? 2,
    assignee: opts.assignee ?? "",
    created_by: opts.createdBy ?? "Ankur Saxena",
    description: "",
    notes: "",
    design: "",
    acceptance_criteria: "",
    created_at: "2026-06-09T10:00:00Z",
    updated_at: "2026-06-14T15:00:00Z",
    closed_at: null,
    close_reason: null,
    labels: opts.labels ?? [],
    dependencies,
    comments: [],
    parent: null,
  };
}

/**
 * A four-deep epic tree mirroring the real ABS id scheme, where the bug that
 * prompted these tests was found:
 *   e1 (epic) > e2 (epic) > e3 (epic) > t1 (task)
 * plus a sibling task directly under e1 and an unparented orphan.
 */
export function tree(): Bead[] {
  return [
    bead("e1", { type: "epic", title: "Umbrella" }),
    bead("e1.2", { type: "epic", parent: "e1", title: "Phase 2" }),
    bead("e1.2.17", { type: "epic", parent: "e1.2", title: "Build krx" }),
    bead("e1.2.17.1", { parent: "e1.2.17", assignee: "Ankur Saxena" }),
    bead("e1.9", { parent: "e1" }),
    bead("orphan", {}),
  ];
}

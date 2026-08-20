import type { Bead } from "./schema";
import { beadOrigin } from "./attribution";
import { ancestorIds } from "./beads-view";

/**
 * Shared bead filter model used by both the Board and List views. Every facet is
 * multi-select; an empty array means "no constraint" (show all). `search` matches
 * id / title / assignee.
 */
export interface Filters {
  status: string[];
  type: string[];
  priority: number[];
  origin: string[];
  labels: string[];
  /** Epic ids. Matches the epic itself and everything beneath it, at any depth. */
  epic: string[];
  /** Assignee names, plus UNASSIGNED for beads with none. */
  assignee: string[];
  search: string;
}

export const emptyFilters: Filters = {
  status: [],
  type: [],
  priority: [],
  origin: [],
  labels: [],
  epic: [],
  assignee: [],
  search: "",
};

/**
 * Stands in for an empty `assignee` in the facet. A select option needs a
 * non-empty value, and "" would be indistinguishable from "no selection".
 * Double-underscored so it cannot collide with a real actor name.
 */
export const UNASSIGNED = "__unassigned__";

/**
 * `archived` is state, not a tag — it has its own dedicated toggle in the
 * FilterBar and the views hide on it — so it never appears as a label facet
 * option.
 */
export const ARCHIVED_LABEL = "archived";

/**
 * The distinct labels in use across a bead set, sorted, as filter options.
 * Callers pass ALL beads (not the filtered set) so selecting one label doesn't
 * make the other options vanish from the dropdown.
 */
export function labelOptionsFrom(beads: Bead[]): { value: string; label: string }[] {
  const s = new Set<string>();
  for (const b of beads) for (const l of b.labels ?? []) if (l !== ARCHIVED_LABEL) s.add(l);
  return [...s].sort().map((l) => ({ value: l, label: l }));
}

/**
 * The epics in a bead set, as filter options, newest-shallowest first so the
 * top-level epics a user thinks in terms of are not buried under sub-epics.
 * Callers pass ALL beads, for the same reason `labelOptionsFrom` does.
 */
export function epicOptionsFrom(beads: Bead[]): { value: string; label: string }[] {
  return beads
    .filter((b) => b.issue_type === "epic")
    .sort((a, b) => a.id.split(".").length - b.id.split(".").length || a.id.localeCompare(b.id))
    .map((b) => ({ value: b.id, label: b.title }));
}

/**
 * The distinct assignees in use, sorted, as filter options. `UNASSIGNED` leads
 * when anything is unassigned — on a real board it is usually the largest and
 * most useful bucket ("what has nobody picked up?").
 */
export function assigneeOptionsFrom(beads: Bead[]): { value: string; label: string }[] {
  const s = new Set<string>();
  let anyUnassigned = false;
  for (const b of beads) {
    const a = (b.assignee ?? "").trim();
    if (a) s.add(a);
    else anyUnassigned = true;
  }
  const named = [...s].sort().map((a) => ({ value: a, label: a }));
  return anyUnassigned ? [{ value: UNASSIGNED, label: "Unassigned" }, ...named] : named;
}

/** Count of active facet selections (excludes free-text search). */
export function activeFilterCount(f: Filters): number {
  return (
    f.status.length +
    f.type.length +
    f.priority.length +
    f.origin.length +
    f.labels.length +
    f.epic.length +
    f.assignee.length
  );
}

export function matchesFilters(
  b: Bead,
  f: Filters,
  humanAllowlist: string[],
  index: Map<string, Bead>,
): boolean {
  if (f.status.length && !f.status.includes(b.status)) return false;
  if (f.type.length && !f.type.includes(b.issue_type)) return false;
  if (f.priority.length && !f.priority.includes(b.priority)) return false;
  if (f.origin.length && !f.origin.includes(beadOrigin(b, humanAllowlist))) return false;
  // OR within the facet, like every other facet above; AND across facets.
  if (f.labels.length && !f.labels.some((l) => (b.labels ?? []).includes(l))) return false;
  // The epic itself counts as in-scope, not just its descendants: filtering to
  // an epic and not seeing that epic reads as a bug.
  if (f.epic.length) {
    const scope = [b.id, ...ancestorIds(b, index)];
    if (!f.epic.some((e) => scope.includes(e))) return false;
  }
  if (f.assignee.length && !f.assignee.includes((b.assignee ?? "").trim() || UNASSIGNED))
    return false;
  const q = f.search.trim().toLowerCase();
  if (
    q &&
    !(
      b.title.toLowerCase().includes(q) ||
      b.id.toLowerCase().includes(q) ||
      (b.assignee ?? "").toLowerCase().includes(q) ||
      (b.labels ?? []).some((l) => l.toLowerCase().includes(q))
    )
  )
    return false;
  return true;
}

/** Immutable toggle of a value in a string array. */
export function toggleStr(arr: string[], v: string): string[] {
  return arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v];
}

/** Immutable toggle of a value in a number array. */
export function toggleNum(arr: number[], v: number): number[] {
  return arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v];
}

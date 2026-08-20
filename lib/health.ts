import type { Bead } from "./schema";

/**
 * One `bd lint` result: a bead missing a section its issue type requires.
 * Shape mirrors `bd lint --json` -> results[].
 */
export interface LintFinding {
  id: string;
  title: string;
  type: string;
  missing: string[];
  warnings?: number;
}

export type FindingKind = "childless-epic" | "type-title-mismatch" | "dangling-dep";

export interface StructuralFinding {
  kind: FindingKind;
  id: string;
  title: string;
  detail: string;
}

export const FINDING_LABELS: Record<FindingKind, string> = {
  "childless-epic": "Epic with no children",
  "type-title-mismatch": "Titled [epic] but not typed epic",
  "dangling-dep": "Depends on a bead that does not exist",
};

/** A title that ANNOUNCES itself as an epic, e.g. "[epic] REVIEW QUEUE". */
const TITLE_CLAIMS_EPIC = /^\s*\[epic\]/i;

/**
 * Board problems that are structural rather than editorial — the things `bd
 * lint` does not look at. Deliberately low-noise: every finding here is
 * something that is actually wrong, not merely unusual. A bead with no parent
 * is NOT flagged, because standalone work is legitimate and flagging it would
 * bury the real findings.
 *
 * Cycles are not detected here — `bd dep cycles` is authoritative and already
 * answers that.
 */
export function structuralFindings(beads: Bead[]): StructuralFinding[] {
  const ids = new Set(beads.map((b) => b.id));
  const parents = new Set<string>();
  for (const b of beads) {
    for (const d of b.dependencies ?? []) {
      if (d.type === "parent-child") parents.add(d.depends_on_id);
    }
  }

  const out: StructuralFinding[] = [];
  for (const b of beads) {
    if (b.issue_type === "epic" && !parents.has(b.id)) {
      out.push({
        kind: "childless-epic",
        id: b.id,
        title: b.title,
        detail: "Nothing is parented to this epic, so it tracks no work.",
      });
    }

    if (b.issue_type !== "epic" && TITLE_CLAIMS_EPIC.test(b.title)) {
      out.push({
        kind: "type-title-mismatch",
        id: b.id,
        title: b.title,
        detail: `Titled as an epic but typed "${b.issue_type}". Epic-aware commands (bd swarm, bd epic) will skip it.`,
      });
    }

    const missing = (b.dependencies ?? [])
      .map((d) => d.depends_on_id)
      .filter((target) => !ids.has(target));
    if (missing.length) {
      out.push({
        kind: "dangling-dep",
        id: b.id,
        title: b.title,
        detail: `References ${missing.map((m) => `"${m}"`).join(", ")}, which ${
          missing.length === 1 ? "does" : "do"
        } not exist.`,
      });
    }
  }
  return out;
}

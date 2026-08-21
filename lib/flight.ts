import type { Bead } from "./schema";

/** Bead label linking a bead to the cmux workspace working it. Written by `tangent`. */
export const CMUX_LABEL = "cmux:";
/**
 * Bead label recording WHERE a tangent was born when the origin workspace had no
 * bead of its own. Upgraded to a real discovered-from edge when that workspace is
 * later filed. See abs-bh1.8.
 */
export const ORIGIN_LABEL = "origin:";

/**
 * How old a pushed snapshot may get before the UI stops treating it as current.
 * Four hours, not a day: state only refreshes when `tangent` pushes, so if nothing
 * has been filed since the morning what Flight says about live sessions is behind
 * reality — which is exactly when it misleads. A stale-but-quiet chip is worse than
 * a loud one, because it is trusted. (abs-bh1.4)
 */
export const STALE_AFTER_MS = 4 * 60 * 60 * 1000;

export interface Workspace {
  id: string;
  ref: string;
  title: string;
  current_directory: string | null;
}

export interface Tangent {
  bead: Bead;
  sessions: Workspace[];
}
export interface Trunk {
  bead: Bead;
  tangents: Tangent[];
  sessions: Workspace[];
}
export interface OrphanTangent {
  bead: Bead;
  /** The workspace it came out of, which has no bead. May no longer exist. */
  originWorkspace: string;
  sessions: Workspace[];
}
export interface Flight {
  trunks: Trunk[];
  originUnknown: OrphanTangent[];
  unfiled: Workspace[];
}

const labelValue = (b: Bead, prefix: string): string | null => {
  const l = (b.labels ?? []).find((x) => x.startsWith(prefix));
  return l ? l.slice(prefix.length) : null;
};

/**
 * The Flight view's model: work that spawned other work, work whose origin was lost,
 * and workspaces nobody filed.
 *
 * Only `discovered-from` counts as a tangent edge. `parent-child` is deliberately
 * excluded — a subtask is planned decomposition, not something you stumbled into,
 * and conflating them would bury the handful of real tangents under the whole epic tree.
 *
 * Sessions are resolved by looking each `cmux:` label up in the pushed snapshot. A UUID
 * the snapshot does not know is dropped rather than shown as dead: workspace UUIDs
 * survive a cmux restart (abs-bh1.11), so absence really does mean gone.
 */
export function buildFlight(beads: Bead[], workspaces: Workspace[]): Flight {
  const wsById = new Map(workspaces.map((w) => [w.id, w]));
  const sessionsOf = (b: Bead): Workspace[] =>
    (b.labels ?? [])
      .filter((l) => l.startsWith(CMUX_LABEL))
      .map((l) => wsById.get(l.slice(CMUX_LABEL.length)))
      .filter((w): w is Workspace => Boolean(w));

  const byId = new Map(beads.map((b) => [b.id, b]));
  const kids = new Map<string, Bead[]>();
  const hasEdge = new Set<string>();

  for (const b of beads) {
    for (const d of b.dependencies ?? []) {
      if (d.type !== "discovered-from") continue;
      if (!byId.has(d.depends_on_id)) continue;
      kids.set(d.depends_on_id, [...(kids.get(d.depends_on_id) ?? []), b]);
      hasEdge.add(b.id);
    }
  }

  const trunks: Trunk[] = [...kids.entries()]
    .map(([id, children]) => ({
      bead: byId.get(id)!,
      sessions: sessionsOf(byId.get(id)!),
      tangents: children.map((c) => ({ bead: c, sessions: sessionsOf(c) })),
    }))
    // Most-spawning first: a trunk with four tangents is the interesting one.
    .sort((a, b) => b.tangents.length - a.tangents.length || a.bead.id.localeCompare(b.bead.id));

  const originUnknown: OrphanTangent[] = beads
    .filter((b) => !hasEdge.has(b.id) && labelValue(b, ORIGIN_LABEL))
    .map((b) => ({ bead: b, originWorkspace: labelValue(b, ORIGIN_LABEL)!, sessions: sessionsOf(b) }));

  const claimed = new Set(
    beads.flatMap((b) =>
      (b.labels ?? []).filter((l) => l.startsWith(CMUX_LABEL)).map((l) => l.slice(CMUX_LABEL.length)),
    ),
  );
  const unfiled = workspaces.filter((w) => !claimed.has(w.id));

  return { trunks, originUnknown, unfiled };
}

/** Age of a pushed snapshot in ms, or null when there is none or it is unreadable. */
export function snapshotAgeMs(capturedAt: string | null, now: number): number | null {
  if (!capturedAt) return null;
  const t = Date.parse(capturedAt);
  return Number.isFinite(t) ? now - t : null;
}

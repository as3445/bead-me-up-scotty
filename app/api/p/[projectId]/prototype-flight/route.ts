/**
 * PROTOTYPE — throwaway. Delete with the rest of prototype/inflight-surface.
 *
 * Feeds the "work in flight" UI variants. Real beads and real cmux workspaces;
 * the LINK BETWEEN THEM IS SIMULATED, because no `cmux:<uuid>` labels exist yet
 * and a faithful prototype would render "0 in flight, 26 unfiled" and exercise
 * none of the designs being judged.
 *
 * Simulation is title-similarity, deliberately crude — it only has to be good
 * enough to populate the screen so density and hierarchy can be reacted to.
 */
import { readFileSync } from "node:fs";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { getStore } from "@/lib/store";
import { ok, fail } from "@/lib/api";
import type { Bead } from "@/lib/schema";

const pExecFile = promisify(execFile);
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ projectId: string }> };

interface Workspace {
  id: string;
  ref: string;
  title: string;
  current_directory: string | null;
  latest_submitted_at: string | null;
  latest_submitted_message: string | null;
  selected?: boolean;
}

const STOP = new Set([
  "the","a","an","and","or","for","to","of","in","on","at","is","are","was","were",
  "check","fix","add","review","issue","issues","data","from","with","new","use",
]);
const tokens = (s: string) =>
  new Set(
    (s || "")
      .toLowerCase()
      .replace(/[^a-z0-9\s.-]/g, " ")
      .split(/\s+/)
      .filter((t) => t.length > 2 && !STOP.has(t)),
  );

function similarity(a: string, b: string): number {
  const ta = tokens(a);
  const tb = tokens(b);
  if (!ta.size || !tb.size) return 0;
  let hit = 0;
  for (const t of ta) if (tb.has(t)) hit++;
  return hit / Math.min(ta.size, tb.size);
}

/** Prose that admits a bead was born out of other work. */
const TANGENT = /(found (incidentally )?while|surfaced (by|while)|discovered while|noticed while|split out of)([^.\n]*)/i;
/** A bead id or Jira key named in that same sentence — the likely origin. */
const REF = /\b(abs-[a-z0-9]+(?:\.\d+)*|[A-Z]{2,10}-\d{1,6})\b/;

export async function GET(_req: Request, { params }: Ctx) {
  try {
    const { projectId } = await params;
    const store = await getStore(projectId);
    const beads = await store.list();

    let workspaces: Workspace[] = [];
    let cmuxError: string | null = null;
    // cmux's socket REFUSES processes not started inside cmux:
    //   "Access denied - only processes started inside cmux can connect"
    // Scotty runs under a LaunchAgent, so it is outside and cannot poll. For the
    // prototype only, fall back to a snapshot dumped by a cmux-inside shell.
    // This is the finding that invalidated the map's "Scotty polls cmux" note.
    const SNAPSHOT = process.env.PROTOTYPE_WORKSPACES_FILE;
    try {
      let stdout: string;
      try {
        ({ stdout } = await pExecFile("cmux", ["workspace", "list", "--json"], {
          env: { ...process.env, CMUX_QUIET: "1" },
        }));
      } catch (live) {
        if (!SNAPSHOT) throw live;
        stdout = readFileSync(SNAPSHOT, "utf8");
        cmuxError = `live cmux refused (${(live as Error).message.split("\n").pop()?.trim()}); using snapshot`;
      }
      workspaces = (JSON.parse(stdout).workspaces ?? []).map((w: Record<string, unknown>) => ({
        id: String(w.id),
        ref: String(w.ref),
        title: String(w.custom_title || w.title || w.ref),
        current_directory: (w.current_directory as string) ?? null,
        latest_submitted_at: (w.latest_submitted_at as string) ?? null,
        latest_submitted_message: (w.latest_submitted_message as string) ?? null,
        selected: Boolean(w.selected),
      }));
    } catch (e) {
      // PROTOTYPE: surface the reason rather than swallowing it — a silently
      // empty workspace list is indistinguishable from "you have no workspaces".
      cmuxError = (e as Error).message?.slice(0, 300) ?? "unknown";
      workspaces = [];
    }

    // SIMULATED link: best title match above a threshold, one bead per workspace.
    const open = beads.filter((b) => b.status !== "closed" && b.issue_type !== "epic");
    const taken = new Set<string>();
    const links: Record<string, string[]> = {}; // beadId -> workspace ids
    const unfiled: Workspace[] = [];
    for (const w of workspaces) {
      let best: { bead: Bead; score: number } | null = null;
      for (const b of open) {
        if (taken.has(b.id)) continue;
        const score = similarity(w.title, b.title);
        if (!best || score > best.score) best = { bead: b, score };
      }
      if (best && best.score >= 0.34) {
        taken.add(best.bead.id);
        (links[best.bead.id] ??= []).push(w.id);
      } else {
        unfiled.push(w);
      }
    }

    // SIMULATED discovered-from: beads whose prose says they were born mid-task,
    // pointed at whatever bead/Jira key that same sentence names.
    const byRef = new Map<string, string>();
    for (const b of beads) {
      byRef.set(b.id.toLowerCase(), b.id);
      const ext = (b as unknown as { external_ref?: string }).external_ref;
      if (ext) byRef.set(ext.replace(/^jira-|^gitlab-/, "").toLowerCase(), b.id);
    }
    const tangents: { child: string; parent: string | null; evidence: string }[] = [];
    for (const b of beads) {
      const m = TANGENT.exec(b.description ?? "");
      if (!m) continue;
      const ref = REF.exec(m[4] ?? "");
      const parent = ref ? byRef.get(ref[1].toLowerCase()) ?? null : null;
      if (parent === b.id) continue;
      tangents.push({ child: b.id, parent, evidence: m[0].trim().slice(0, 160) });
    }

    return ok({
      simulated: true,
      cmuxError,
      workspaces,
      links,
      unfiled,
      tangents,
      counts: {
        workspaces: workspaces.length,
        linked: Object.keys(links).length,
        unfiled: unfiled.length,
        tangents: tangents.length,
      },
    });
  } catch (e) {
    return fail(e);
  }
}

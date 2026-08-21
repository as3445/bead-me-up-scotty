import "server-only";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Workspace } from "./flight";

/**
 * Scotty CANNOT read cmux. The control socket runs in `cmuxOnly` mode and refuses
 * any process not started inside cmux, and Scotty runs under a LaunchAgent — so it
 * is outside, permanently. Rather than open that ACL (which would grant every
 * same-user process the full socket API, including typing into any terminal), the
 * `tangent` command — which IS inside cmux — pushes a snapshot here. See abs-bh1.7.
 *
 * Consequence, and it must stay visible in the UI: this state is only as fresh as
 * the last capture.
 */
export interface Snapshot {
  capturedAt: string;
  workspaces: Workspace[];
}

function dir(): string {
  const base = process.env.XDG_STATE_HOME || path.join(os.homedir(), ".local", "state");
  return path.join(base, "bead-me-up-scotty");
}

function file(projectId: string): string {
  // Project id is a slug from config, but this builds a path — refuse anything
  // that could climb out of the directory.
  const safe = projectId.replace(/[^A-Za-z0-9._-]/g, "_");
  return path.join(dir(), `workspaces.${safe}.json`);
}

export function readSnapshot(projectId: string): Snapshot | null {
  try {
    const raw = fs.readFileSync(file(projectId), "utf8");
    const d = JSON.parse(raw);
    if (!Array.isArray(d?.workspaces)) return null;
    return { capturedAt: String(d.capturedAt ?? ""), workspaces: d.workspaces as Workspace[] };
  } catch {
    return null; // absent or unreadable — the view says "never synced", which is true
  }
}

export function writeSnapshot(projectId: string, workspaces: Workspace[]): Snapshot {
  const snap: Snapshot = { capturedAt: new Date().toISOString(), workspaces };
  fs.mkdirSync(dir(), { recursive: true, mode: 0o700 });
  fs.writeFileSync(file(projectId), JSON.stringify(snap), { mode: 0o600 });
  return snap;
}

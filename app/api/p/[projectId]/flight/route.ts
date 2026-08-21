import { z } from "zod";
import { getStore } from "@/lib/store";
import { ok, fail } from "@/lib/api";
import { buildFlight, snapshotAgeMs } from "@/lib/flight";
import { readSnapshot, writeSnapshot } from "@/lib/workspace-snapshot";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ projectId: string }> };

/** Shape `cmux workspace list --json` emits, narrowed to what Flight uses. */
const pushSchema = z.object({
  workspaces: z
    .array(
      z.object({
        id: z.string().min(1),
        ref: z.string().default(""),
        title: z.string().default(""),
        current_directory: z.string().nullable().default(null),
      }),
    )
    .max(500),
});

export async function GET(_req: Request, { params }: Ctx) {
  try {
    const { projectId } = await params;
    const store = await getStore(projectId);
    const [beads, snap] = [await store.list(), readSnapshot(projectId)];
    return ok({
      ...buildFlight(beads, snap?.workspaces ?? []),
      capturedAt: snap?.capturedAt ?? null,
      ageMs: snapshotAgeMs(snap?.capturedAt ?? null, Date.now()),
    });
  } catch (e) {
    return fail(e);
  }
}

/** Receives a workspace snapshot pushed by `tangent`, which runs inside cmux. */
export async function POST(req: Request, { params }: Ctx) {
  try {
    const { projectId } = await params;
    const { workspaces } = pushSchema.parse(await req.json());
    const snap = writeSnapshot(projectId, workspaces);
    return ok({ capturedAt: snap.capturedAt, count: workspaces.length });
  } catch (e) {
    return fail(e);
  }
}

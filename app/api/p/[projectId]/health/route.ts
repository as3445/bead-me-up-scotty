import { getStore } from "@/lib/store";
import { ok, fail } from "@/lib/api";
import { structuralFindings } from "@/lib/health";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ projectId: string }> };

/**
 * Board health in one round trip: `bd lint` warnings, `bd dep cycles`, and the
 * structural checks derived from the bead set itself. One route rather than
 * three so the view renders in a single request.
 *
 * lint and cycles run concurrently, but a failure in either must not take the
 * whole view down — a board with no lint support should still show structural
 * findings — so each degrades to empty independently.
 */
export async function GET(_req: Request, { params }: Ctx) {
  try {
    const { projectId } = await params;
    const store = await getStore(projectId);
    const [beads, lint, cycles] = await Promise.all([
      store.list(),
      store.lint().catch(() => []),
      store.cycles().catch(() => []),
    ]);
    return ok({ lint, cycles, structural: structuralFindings(beads) });
  } catch (e) {
    return fail(e);
  }
}

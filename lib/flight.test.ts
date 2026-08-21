import { describe, expect, it } from "vitest";
import { CMUX_LABEL, ORIGIN_LABEL, buildFlight, snapshotAgeMs, STALE_AFTER_MS } from "./flight";
import { bead } from "./test-fixtures";

const ws = (id: string, title: string) => ({ id, ref: "workspace:1", title, current_directory: null });

describe("trunks and tangents", () => {
  it("groups tangents under the bead they were discovered from", () => {
    const trunk = bead("t1", { title: "Investigate the thing" });
    const kid = { ...bead("k1"), dependencies: [{ issue_id: "k1", depends_on_id: "t1", type: "discovered-from" }] };
    const f = buildFlight([trunk, kid], []);
    expect(f.trunks).toHaveLength(1);
    expect(f.trunks[0].bead.id).toBe("t1");
    expect(f.trunks[0].tangents.map((t) => t.bead.id)).toEqual(["k1"]);
  });

  it("ignores parent-child edges — a subtask is not a tangent", () => {
    const parent = bead("p1", { type: "epic" });
    const child = bead("c1", { parent: "p1" });
    expect(buildFlight([parent, child], []).trunks).toHaveLength(0);
  });

  it("puts a bead with an origin label but no edge in originUnknown", () => {
    const b = { ...bead("x1"), labels: [`${ORIGIN_LABEL}GONE-UUID`] };
    const f = buildFlight([b], []);
    expect(f.originUnknown.map((x) => x.bead.id)).toEqual(["x1"]);
    expect(f.originUnknown[0].originWorkspace).toBe("GONE-UUID");
  });

  it("does not list a bead as originUnknown once it has a real edge", () => {
    const trunk = bead("t1");
    const kid = {
      ...bead("k1"),
      labels: [`${ORIGIN_LABEL}SOME-UUID`],
      dependencies: [{ issue_id: "k1", depends_on_id: "t1", type: "discovered-from" }],
    };
    const f = buildFlight([trunk, kid], []);
    expect(f.originUnknown).toHaveLength(0);
    expect(f.trunks[0].tangents).toHaveLength(1);
  });

  it("leaves ordinary beads out of both groups", () => {
    const f = buildFlight([bead("a"), bead("b")], []);
    expect(f.trunks).toHaveLength(0);
    expect(f.originUnknown).toHaveLength(0);
  });

  it("orders trunks by tangent count, most first", () => {
    const beads = [
      bead("t1"), bead("t2"),
      { ...bead("a"), dependencies: [{ issue_id: "a", depends_on_id: "t1", type: "discovered-from" }] },
      { ...bead("b"), dependencies: [{ issue_id: "b", depends_on_id: "t2", type: "discovered-from" }] },
      { ...bead("c"), dependencies: [{ issue_id: "c", depends_on_id: "t2", type: "discovered-from" }] },
    ];
    expect(buildFlight(beads, []).trunks.map((t) => t.bead.id)).toEqual(["t2", "t1"]);
  });
});

describe("sessions", () => {
  it("attaches a live workspace to the bead that claims it", () => {
    const b = { ...bead("t1"), labels: [`${CMUX_LABEL}W1`] };
    const kid = { ...bead("k1"), dependencies: [{ issue_id: "k1", depends_on_id: "t1", type: "discovered-from" }] };
    const f = buildFlight([b, kid], [ws("W1", "the workspace")]);
    expect(f.trunks[0].sessions.map((s) => s.title)).toEqual(["the workspace"]);
  });

  it("drops a cmux label whose workspace no longer exists", () => {
    const b = { ...bead("t1"), labels: [`${CMUX_LABEL}DEAD`] };
    const kid = { ...bead("k1"), dependencies: [{ issue_id: "k1", depends_on_id: "t1", type: "discovered-from" }] };
    // Sound only because UUIDs survive restart (abs-bh1.11) — a UUID cmux does
    // not know really does mean gone, not renumbered.
    expect(buildFlight([b, kid], [ws("ALIVE", "other")]).trunks[0].sessions).toHaveLength(0);
  });
});

describe("unfiled", () => {
  it("lists workspaces no bead claims", () => {
    const b = { ...bead("t1"), labels: [`${CMUX_LABEL}W1`] };
    const f = buildFlight([b], [ws("W1", "claimed"), ws("W2", "nobody claims me")]);
    expect(f.unfiled.map((w) => w.title)).toEqual(["nobody claims me"]);
  });

  it("is empty when every workspace is claimed", () => {
    const b = { ...bead("t1"), labels: [`${CMUX_LABEL}W1`] };
    expect(buildFlight([b], [ws("W1", "claimed")]).unfiled).toHaveLength(0);
  });

  it("counts a workspace as claimed even by a closed bead", () => {
    const b = { ...bead("t1", { status: "closed" }), labels: [`${CMUX_LABEL}W1`] };
    expect(buildFlight([b], [ws("W1", "claimed")]).unfiled).toHaveLength(0);
  });
});

describe("snapshot age", () => {
  it("is null without a snapshot", () => {
    expect(snapshotAgeMs(null, 1000)).toBeNull();
  });

  it("measures from the capture time", () => {
    expect(snapshotAgeMs("1970-01-01T00:00:00.000Z", 5000)).toBe(5000);
  });

  it("treats an unparseable timestamp as unknown rather than as fresh", () => {
    expect(snapshotAgeMs("not-a-date", 5000)).toBeNull();
  });

  it("goes stale after four hours — the working-day threshold from abs-bh1.4", () => {
    expect(STALE_AFTER_MS).toBe(4 * 60 * 60 * 1000);
  });
});

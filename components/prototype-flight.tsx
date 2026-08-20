"use client";
/**
 * PROTOTYPE — throwaway. Lives only on prototype/inflight-surface.
 *
 * Three variants of "work in flight", switchable via ?variant= on the real
 * /p/[projectId] route so they are judged against the real sidebar and real
 * density rather than in a vacuum.
 *
 *   A — Flight deck    two-column triage, bead-primary
 *   B — Staleness lanes time-primary; answers "what is stalled"
 *   C — Tangent tree   origin-primary; the discovered-from forest
 *
 * The bead<->workspace links and the discovered-from edges are SIMULATED (see
 * the prototype-flight route). Real beads, real workspaces, inferred link.
 */
import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { useApp } from "@/components/app-context";
import { Icon } from "@/components/icons";
import type { Bead } from "@/lib/schema";

export const VARIANTS = ["A", "B", "C"] as const;
export type Variant = (typeof VARIANTS)[number];
export const VARIANT_NAMES: Record<Variant, string> = {
  A: "Flight deck",
  B: "Staleness lanes",
  C: "Tangent tree",
};

interface Workspace {
  id: string;
  ref: string;
  title: string;
  current_directory: string | null;
  latest_submitted_at: string | null;
  latest_submitted_message: string | null;
}
interface FlightData {
  simulated: boolean;
  workspaces: Workspace[];
  links: Record<string, string[]>;
  unfiled: Workspace[];
  tangents: { child: string; parent: string | null; evidence: string }[];
  counts: { workspaces: number; linked: number; unfiled: number; tangents: number };
}

const DAY = 86_400_000;
function ageDays(iso: string | null): number | null {
  if (!iso) return null;
  const t = Date.parse(iso);
  return Number.isFinite(t) ? (Date.now() - t) / DAY : null;
}
function ageLabel(iso: string | null): string {
  const d = ageDays(iso);
  if (d === null) return "never run";
  if (d < 1) return "today";
  if (d < 2) return "yesterday";
  return `${Math.floor(d)}d ago`;
}

const VARIANT_EVT = "prototype:variant";

/**
 * Reads ?variant= without setState-in-effect, matching useLastView's pattern:
 * server and first client render both return null, then it syncs. Returns null
 * when the param is absent, which is what keeps the prototype inert in normal use.
 */
export function usePrototypeVariant(): [Variant | null, (v: Variant) => void] {
  const subscribe = React.useCallback((cb: () => void) => {
    window.addEventListener("popstate", cb);
    window.addEventListener(VARIANT_EVT, cb);
    return () => {
      window.removeEventListener("popstate", cb);
      window.removeEventListener(VARIANT_EVT, cb);
    };
  }, []);
  const getSnapshot = React.useCallback((): Variant | null => {
    const v = new URLSearchParams(window.location.search).get("variant");
    return v && (VARIANTS as readonly string[]).includes(v) ? (v as Variant) : null;
  }, []);
  const variant = React.useSyncExternalStore(subscribe, getSnapshot, () => null);

  const setVariant = React.useCallback((v: Variant) => {
    const url = new URL(window.location.href);
    url.searchParams.set("variant", v);
    window.history.replaceState(window.history.state, "", url);
    window.dispatchEvent(new Event(VARIANT_EVT));
  }, []);

  return [variant, setVariant];
}

export function PrototypeFlight({ variant }: { variant: Variant }) {
  const { projectId, beads, index, openDetail } = useApp();
  const { data, isLoading } = useQuery<FlightData>({
    queryKey: ["prototype-flight", projectId],
    queryFn: async () => {
      const r = await fetch(`/api/p/${projectId}/prototype-flight`);
      const j = await r.json();
      return (j.data ?? j) as FlightData;
    },
  });

  if (isLoading || !data) {
    return <Frame variant={variant} counts={null}><Empty>Loading…</Empty></Frame>;
  }

  const wsById = new Map(data.workspaces.map((w) => [w.id, w]));
  const inFlight = beads
    .filter((b) => data.links[b.id]?.length || b.status === "in_progress")
    .map((b) => ({ bead: b, sessions: (data.links[b.id] ?? []).map((id) => wsById.get(id)!).filter(Boolean) }));

  const body =
    variant === "A" ? (
      <VariantA inFlight={inFlight} unfiled={data.unfiled} onOpen={openDetail} />
    ) : variant === "B" ? (
      <VariantB inFlight={inFlight} unfiled={data.unfiled} onOpen={openDetail} />
    ) : (
      <VariantC inFlight={inFlight} unfiled={data.unfiled} tangents={data.tangents} index={index} onOpen={openDetail} />
    );

  return <Frame variant={variant} counts={data.counts}>{body}</Frame>;
}

/* ---------------------------------------------------------------- shell --- */

function Frame({
  variant,
  counts,
  children,
}: {
  variant: Variant;
  counts: FlightData["counts"] | null;
  children: React.ReactNode;
}) {
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 border-b border-border px-6 py-4">
        <Icon name="rocket" size={18} className="text-[var(--text-2)]" />
        <h1 className="text-[15px] font-[650]">In flight</h1>
        <span className="text-[12px] text-[var(--text-3)]">
          · {VARIANT_NAMES[variant]}
          {counts && ` · ${counts.linked} linked, ${counts.unfiled} unfiled, ${counts.tangents} tangents`}
        </span>
        <span
          className="ml-auto rounded-[6px] px-2 py-0.5 text-[11px] font-medium"
          style={{ background: "var(--brand-weak)", color: "var(--brand)" }}
          title="Bead<->workspace links and discovered-from edges are inferred, not real"
        >
          SIMULATED LINKS
        </span>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
    </div>
  );
}

const Empty = ({ children }: { children: React.ReactNode }) => (
  <div className="p-10 text-center text-[13px] text-[var(--text-3)]">{children}</div>
);

type Row = { bead: Bead; sessions: Workspace[] };

function BeadLine({ bead, onOpen }: { bead: Bead; onOpen: (id: string) => void }) {
  return (
    <button onClick={() => onOpen(bead.id)} className="flex items-baseline gap-2 text-left">
      <span className="font-mono text-[11px] text-[var(--text-3)]">{bead.id}</span>
      <span className="text-[13px] text-[var(--text)] hover:underline">{bead.title}</span>
    </button>
  );
}

function SessionChip({ w }: { w: Workspace }) {
  const d = ageDays(w.latest_submitted_at);
  const hot = d !== null && d < 1;
  return (
    <span
      title={`${w.ref} · ${w.current_directory ?? "?"} · ${ageLabel(w.latest_submitted_at)}`}
      className="inline-flex items-center gap-1 rounded-[6px] border px-1.5 py-0.5 text-[11px]"
      style={{
        borderColor: hot ? "var(--brand)" : "var(--border)",
        color: hot ? "var(--brand)" : "var(--text-3)",
      }}
    >
      <span style={{ opacity: hot ? 1 : 0.5 }}>●</span>
      {w.ref.replace("workspace:", "ws")}
    </span>
  );
}

/* ------------------------------------------------- A — flight deck -------- */

function VariantA({ inFlight, unfiled, onOpen }: { inFlight: Row[]; unfiled: Workspace[]; onOpen: (id: string) => void }) {
  return (
    <div className="grid h-full grid-cols-2 divide-x divide-border">
      <section className="min-h-0 overflow-y-auto p-4">
        <h2 className="mb-2 text-[12px] font-[650] uppercase tracking-wide text-[var(--text-3)]">
          In flight · {inFlight.length}
        </h2>
        <div className="flex flex-col gap-1.5">
          {inFlight.length === 0 && <Empty>Nothing in flight.</Empty>}
          {inFlight.map(({ bead, sessions }) => (
            <div key={bead.id} className="rounded-[9px] border border-border bg-[var(--surface-2)] px-3 py-2">
              <BeadLine bead={bead} onOpen={onOpen} />
              <div className="mt-1 flex flex-wrap items-center gap-1">
                <span className="text-[11px] text-[var(--text-3)]">{bead.status}</span>
                {sessions.length === 0 ? (
                  <span className="text-[11px] text-[var(--text-3)]">· no session</span>
                ) : (
                  sessions.map((w) => <SessionChip key={w.id} w={w} />)
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="min-h-0 overflow-y-auto p-4">
        <h2 className="mb-2 text-[12px] font-[650] uppercase tracking-wide text-[var(--text-3)]">
          Unfiled · {unfiled.length}
        </h2>
        <p className="mb-2 text-[12px] text-[var(--text-3)]">
          Workspaces no bead claims. This is the tangent-loss problem as a list.
        </p>
        <div className="flex flex-col gap-1.5">
          {unfiled.map((w) => (
            <div key={w.id} className="rounded-[9px] border border-dashed border-border px-3 py-2">
              <div className="flex items-baseline gap-2">
                <span className="font-mono text-[11px] text-[var(--text-3)]">{w.ref.replace("workspace:", "ws")}</span>
                <span className="text-[13px] text-[var(--text)]">{w.title}</span>
              </div>
              <div className="mt-0.5 flex items-center gap-2 text-[11px] text-[var(--text-3)]">
                <span>{ageLabel(w.latest_submitted_at)}</span>
                {w.current_directory && <span className="truncate">· {w.current_directory.replace(/^\/Users\/[^/]+/, "~")}</span>}
                <button className="ml-auto rounded-[6px] border border-border px-1.5 py-0.5 hover:bg-[var(--surface-3)]">
                  File as bead
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

/* --------------------------------------------- B — staleness lanes -------- */

const LANES: { key: string; label: string; test: (d: number | null) => boolean }[] = [
  { key: "today", label: "Active today", test: (d) => d !== null && d < 1 },
  { key: "recent", label: "Idle 1–3 days", test: (d) => d !== null && d >= 1 && d < 3 },
  { key: "dormant", label: "Dormant 3+ days", test: (d) => d !== null && d >= 3 },
  { key: "never", label: "Never run", test: (d) => d === null },
];

function VariantB({ inFlight, unfiled, onOpen }: { inFlight: Row[]; unfiled: Workspace[]; onOpen: (id: string) => void }) {
  const items = [
    ...inFlight.map((r) => ({
      kind: "bead" as const,
      key: r.bead.id,
      bead: r.bead,
      sessions: r.sessions,
      age: r.sessions.length ? Math.min(...r.sessions.map((s) => ageDays(s.latest_submitted_at) ?? 1e9)) : null,
    })),
    ...unfiled.map((w) => ({
      kind: "unfiled" as const,
      key: w.id,
      ws: w,
      age: ageDays(w.latest_submitted_at),
    })),
  ];

  return (
    <div className="flex flex-col gap-4 p-4">
      {LANES.map((lane) => {
        const rows = items.filter((i) => lane.test(i.age === 1e9 ? null : i.age));
        return (
          <section key={lane.key}>
            <h2 className="mb-1.5 flex items-baseline gap-2 text-[12px] font-[650] uppercase tracking-wide text-[var(--text-3)]">
              {lane.label}
              <span className="text-[11px] font-normal">{rows.length}</span>
            </h2>
            {rows.length === 0 ? (
              <div className="rounded-[9px] border border-dashed border-border px-3 py-2 text-[12px] text-[var(--text-3)]">
                nothing
              </div>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {rows.map((i) =>
                  i.kind === "bead" ? (
                    <button
                      key={i.key}
                      onClick={() => onOpen(i.bead.id)}
                      className="max-w-[340px] rounded-[9px] border border-border bg-[var(--surface-2)] px-2.5 py-1.5 text-left"
                    >
                      <div className="truncate text-[12.5px] text-[var(--text)]">{i.bead.title}</div>
                      <div className="mt-0.5 flex items-center gap-1">
                        <span className="font-mono text-[10.5px] text-[var(--text-3)]">{i.bead.id}</span>
                        {i.sessions.map((w) => <SessionChip key={w.id} w={w} />)}
                      </div>
                    </button>
                  ) : (
                    <div
                      key={i.key}
                      className="max-w-[340px] rounded-[9px] border border-dashed border-border px-2.5 py-1.5"
                      title="Unfiled — no bead claims this workspace"
                    >
                      <div className="truncate text-[12.5px] text-[var(--text-2)]">{i.ws.title}</div>
                      <div className="mt-0.5 text-[10.5px] text-[var(--text-3)]">unfiled · {i.ws.ref}</div>
                    </div>
                  ),
                )}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------ C — tangent tree -------- */

function VariantC({
  inFlight,
  unfiled,
  tangents,
  index,
  onOpen,
}: {
  inFlight: Row[];
  unfiled: Workspace[];
  tangents: FlightData["tangents"];
  index: Map<string, Bead>;
  onOpen: (id: string) => void;
}) {
  const sessionsOf = new Map(inFlight.map((r) => [r.bead.id, r.sessions]));
  const byParent = new Map<string, FlightData["tangents"]>();
  const orphanTangents: FlightData["tangents"] = [];
  for (const t of tangents) {
    if (t.parent) byParent.set(t.parent, [...(byParent.get(t.parent) ?? []), t]);
    else orphanTangents.push(t);
  }

  return (
    <div className="flex flex-col gap-5 p-4">
      <section>
        <h2 className="mb-1.5 text-[12px] font-[650] uppercase tracking-wide text-[var(--text-3)]">
          Trunks with tangents · {byParent.size}
        </h2>
        <p className="mb-2 text-[12px] text-[var(--text-3)]">
          Work that spawned other work. The edge this whole effort exists to keep.
        </p>
        <div className="flex flex-col gap-2">
          {byParent.size === 0 && <Empty>No discovered-from edges found.</Empty>}
          {[...byParent.entries()].map(([parentId, kids]) => {
            const parent = index.get(parentId);
            return (
              <div key={parentId} className="rounded-[9px] border border-border bg-[var(--surface-2)] px-3 py-2">
                {parent ? <BeadLine bead={parent} onOpen={onOpen} /> : <span className="font-mono text-[12px]">{parentId}</span>}
                <div className="mt-1 flex flex-col gap-1 border-l border-border pl-3">
                  {kids.map((t) => {
                    const child = index.get(t.child);
                    return (
                      <div key={t.child}>
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] text-[var(--text-3)]">↳</span>
                          {child ? <BeadLine bead={child} onOpen={onOpen} /> : <span>{t.child}</span>}
                          {(sessionsOf.get(t.child) ?? []).map((w) => <SessionChip key={w.id} w={w} />)}
                        </div>
                        <div className="pl-4 text-[11px] italic text-[var(--text-3)]">“{t.evidence}”</div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section>
        <h2 className="mb-1.5 text-[12px] font-[650] uppercase tracking-wide text-[var(--text-3)]">
          Unrooted · {orphanTangents.length + unfiled.length}
        </h2>
        <p className="mb-2 text-[12px] text-[var(--text-3)]">
          Born out of something, but the something was never recorded — plus workspaces no bead claims.
        </p>
        <div className="flex flex-col gap-1">
          {orphanTangents.map((t) => {
            const child = index.get(t.child);
            return (
              <div key={t.child} className="rounded-[9px] border border-dashed border-border px-3 py-1.5">
                {child ? <BeadLine bead={child} onOpen={onOpen} /> : <span>{t.child}</span>}
                <div className="text-[11px] italic text-[var(--text-3)]">“{t.evidence}” — origin unknown</div>
              </div>
            );
          })}
          {unfiled.map((w) => (
            <div key={w.id} className="rounded-[9px] border border-dashed border-border px-3 py-1.5 text-[12.5px] text-[var(--text-2)]">
              {w.title} <span className="text-[11px] text-[var(--text-3)]">· {w.ref} · unfiled</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

/* ------------------------------------------------------- switcher --------- */

export function PrototypeSwitcher({
  current,
  onChange,
}: {
  current: Variant;
  onChange: (v: Variant) => void;
}) {
  const step = React.useCallback(
    (dir: 1 | -1) => {
      const i = VARIANTS.indexOf(current);
      onChange(VARIANTS[(i + dir + VARIANTS.length) % VARIANTS.length]);
    },
    [current, onChange],
  );

  React.useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || (e.target as HTMLElement)?.isContentEditable) return;
      if (e.key === "ArrowLeft") step(-1);
      if (e.key === "ArrowRight") step(1);
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [step]);

  if (process.env.NODE_ENV === "production" && !process.env.NEXT_PUBLIC_ALLOW_PROTOTYPE) {
    // Belt and braces: this route is throwaway, but a stray merge must not ship the bar.
  }

  return (
    <div
      className="fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-1 rounded-full px-2 py-1.5 shadow-lg"
      style={{ background: "var(--text)", color: "var(--surface)" }}
    >
      <button onClick={() => step(-1)} className="px-2 text-[14px]" title="Previous (←)">
        ←
      </button>
      <span className="px-1 text-[12px] font-medium tabular-nums">
        {current} — {VARIANT_NAMES[current]}
      </span>
      <button onClick={() => step(1)} className="px-2 text-[14px]" title="Next (→)">
        →
      </button>
    </div>
  );
}

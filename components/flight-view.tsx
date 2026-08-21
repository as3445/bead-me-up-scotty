"use client";
import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { useApp } from "@/components/app-context";
import { Icon } from "@/components/icons";
import { api } from "@/lib/api-client";
import { STALE_AFTER_MS, type Trunk, type OrphanTangent, type Workspace } from "@/lib/flight";
import type { Bead } from "@/lib/schema";

/**
 * Work that spawned other work, drawn as the shape it has — plus everything nobody
 * filed. Its own view, deliberately: it never replaces the Board.
 *
 * discovered-from edges render ONLY here. Graph already draws dependencies, and
 * "blocks" and "came out of" are not the same arrow; putting both on one canvas
 * muddles two relationships (abs-bh1.4).
 */
export function FlightView() {
  const { projectId, openDetail } = useApp();
  const { data, isLoading, error } = useQuery({
    queryKey: ["flight", projectId],
    queryFn: () => api.flight(projectId),
  });

  const trunks = data?.trunks ?? [];
  const unknown = data?.originUnknown ?? [];
  const unfiled = data?.unfiled ?? [];
  const tangentCount = trunks.reduce((n, t) => n + t.tangents.length, 0);

  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-wrap items-center gap-2 border-b border-border px-6 py-4">
        <Icon name="graph" size={18} className="text-[var(--text-2)]" />
        <h1 className="text-[15px] font-[650]">Flight</h1>
        {!isLoading && !error && (
          <span className="text-[12px] text-[var(--text-3)]">
            · {trunks.length} trunk{trunks.length === 1 ? "" : "s"} · {tangentCount} tangent
            {tangentCount === 1 ? "" : "s"} · {unfiled.length} unfiled
          </span>
        )}
        <SnapshotChip ageMs={data?.ageMs ?? null} capturedAt={data?.capturedAt ?? null} />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        {error ? (
          <Empty>Couldn’t load Flight. {(error as Error).message}</Empty>
        ) : isLoading ? (
          <Empty>Loading…</Empty>
        ) : trunks.length + unknown.length + unfiled.length === 0 ? (
          <Empty>
            Nothing in flight. File a tangent with{" "}
            <span className="font-mono text-[12px]">tangent &quot;…&quot;</span> and it shows up here,
            carrying the work it came out of.
          </Empty>
        ) : (
          <div className="mx-auto flex max-w-4xl flex-col gap-6">
            {trunks.length > 0 && (
              <Section title="Trunks with tangents" count={trunks.length}
                hint="Work that spawned other work. The indent is the relationship.">
                <div className="flex flex-col gap-2.5">
                  {trunks.map((t) => <TrunkRow key={t.bead.id} trunk={t} onOpen={openDetail} />)}
                </div>
              </Section>
            )}

            {unknown.length > 0 && (
              <Section title="Origin lost" count={unknown.length}
                hint="Born as a tangent, but the workspace it came out of was never filed and is gone. Different from born-standalone — the label is the only trace.">
                <div className="flex flex-col gap-1">
                  {unknown.map((o) => (
                    <div key={o.bead.id} className="rounded-[9px] border border-dashed border-border px-3 py-1.5">
                      <BeadLine bead={o.bead} onOpen={openDetail} sessions={o.sessions} />
                      <div className="font-mono text-[10.5px] text-[var(--text-3)]">
                        origin:{o.originWorkspace.slice(0, 8)}…
                      </div>
                    </div>
                  ))}
                </div>
              </Section>
            )}

            {unfiled.length > 0 && (
              <Section title="Unfiled workspaces" count={unfiled.length}
                hint="Workspaces no bead claims. This is the tangent-loss problem as a list.">
                <div className="grid gap-x-4 gap-y-1 [grid-template-columns:repeat(auto-fill,minmax(17rem,1fr))]">
                  {unfiled.map((w) => <UnfiledRow key={w.id} ws={w} />)}
                </div>
              </Section>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Snapshot age. Quiet while current, loud once stale — state only refreshes when
 * `tangent` pushes, so it can go silently out of date and a trusted-but-wrong
 * reading is worse than a noisy one.
 */
function SnapshotChip({ ageMs, capturedAt }: { ageMs: number | null; capturedAt: string | null }) {
  const stale = ageMs !== null && ageMs > STALE_AFTER_MS;
  const label =
    ageMs === null ? "never synced" : ageMs < 60_000 ? "just now" : `${rel(ageMs)} ago`;
  return (
    <span
      title={capturedAt ? `Workspaces pushed by \`tangent\` at ${capturedAt}` : "No workspace snapshot yet — run `tangent --sync` inside cmux"}
      className="ml-auto inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11.5px]"
      style={{
        borderColor: stale || ageMs === null ? "var(--brand)" : "var(--border)",
        color: stale || ageMs === null ? "var(--brand)" : "var(--text-3)",
      }}
    >
      <span>{stale || ageMs === null ? "▲" : "●"}</span>
      workspaces {label}
    </span>
  );
}

const rel = (ms: number) => {
  const m = Math.floor(ms / 60_000);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  return h < 48 ? `${h}h` : `${Math.floor(h / 24)}d`;
};

function Section({ title, count, hint, children }: {
  title: string; count: number; hint?: string; children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-1.5">
      <div className="flex items-baseline gap-2">
        <h2 className="text-[12px] font-[650] uppercase tracking-wide text-[var(--text-3)]">{title}</h2>
        <span className="text-[11.5px] text-[var(--text-3)]">{count}</span>
      </div>
      {hint && <p className="max-w-[62ch] text-[12px] text-[var(--text-3)]">{hint}</p>}
      {children}
    </section>
  );
}

const Empty = ({ children }: { children: React.ReactNode }) => (
  <div className="mx-auto max-w-[52ch] p-10 text-center text-[13px] text-[var(--text-3)]">{children}</div>
);

function BeadLine({ bead, onOpen, sessions }: { bead: Bead; onOpen: (id: string) => void; sessions: Workspace[] }) {
  return (
    <div className="flex min-w-0 items-baseline gap-2">
      <button onClick={() => onOpen(bead.id)} className="flex min-w-0 items-baseline gap-2 text-left">
        <span className="flex-none font-mono text-[11px] text-[var(--text-3)]">{bead.id}</span>
        <span className="truncate text-[13px] text-[var(--text)] hover:underline">{bead.title}</span>
      </button>
      {sessions.map((w) => <SessionChip key={w.id} ws={w} />)}
    </div>
  );
}

/**
 * An anchor to cmux://workspace/<uuid> — confirmed working on the installed build.
 * No socket, no helper: LaunchServices hands it to cmux, which focuses the window
 * and the tab, and launches cmux first if it is not running (abs-bh1.10).
 */
function SessionChip({ ws }: { ws: Workspace }) {
  return (
    <a
      href={`cmux://workspace/${ws.id}`}
      title={`Open ${ws.ref} in cmux — ${ws.title}`}
      className="inline-flex flex-none items-center gap-1 rounded-[6px] border px-1.5 py-0.5 text-[11px] no-underline"
      style={{ borderColor: "var(--brand)", color: "var(--brand)" }}
    >
      <span>⧉</span>
      {ws.ref.replace("workspace:", "ws") || "open"}
    </a>
  );
}

function TrunkRow({ trunk, onOpen }: { trunk: Trunk; onOpen: (id: string) => void }) {
  return (
    <div className="rounded-[9px] border border-border bg-[var(--surface-2)] px-3 py-2">
      <BeadLine bead={trunk.bead} onOpen={onOpen} sessions={trunk.sessions} />
      <div className="mt-1 flex flex-col gap-0.5 border-l-2 border-[var(--brand)] pl-3">
        {trunk.tangents.map((t) => (
          <div key={t.bead.id} className="flex min-w-0 items-baseline gap-1.5">
            <span className="flex-none text-[11px] text-[var(--brand)]">↳</span>
            <BeadLine bead={t.bead} onOpen={onOpen} sessions={t.sessions} />
          </div>
        ))}
      </div>
    </div>
  );
}

function UnfiledRow({ ws }: { ws: Workspace }) {
  return (
    <div className="flex min-w-0 items-baseline gap-2 py-0.5">
      <span className="flex-none font-mono text-[10.5px] text-[var(--text-3)]">
        {ws.ref.replace("workspace:", "ws")}
      </span>
      <a
        href={`cmux://workspace/${ws.id}`}
        className="truncate text-[12.5px] text-[var(--text-2)] no-underline hover:underline"
        title={ws.current_directory ?? undefined}
      >
        {ws.title}
      </a>
    </div>
  );
}

export type { OrphanTangent };

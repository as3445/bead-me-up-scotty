"use client";
import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { useApp } from "@/components/app-context";
import { Icon } from "@/components/icons";
import { api } from "@/lib/api-client";
import { FINDING_LABELS, type FindingKind, type StructuralFinding } from "@/lib/health";

/**
 * Board health: what is wrong with the beads themselves, as opposed to Insights,
 * which is about how work flows over time.
 *
 * Three sources, deliberately in one view because they answer one question
 * ("what should I fix?"): `bd lint` template warnings, `bd dep cycles`, and the
 * structural checks in lib/health.ts.
 */
export function HealthView() {
  const { projectId, openDetail } = useApp();
  const { data, isLoading, error } = useQuery({
    queryKey: ["health", projectId],
    queryFn: () => api.health(projectId),
  });

  const lint = data?.lint ?? [];
  const structural = data?.structural ?? [];
  const cycles = data?.cycles ?? [];
  const total = lint.length + structural.length + cycles.length;

  // Grouped inline rather than memoised: `structural` is a fresh array on every
  // render (it comes from `data?.structural ?? []`), so a useMemo keyed on it
  // would re-run every time anyway while claiming not to.
  const byKind = new Map<FindingKind, StructuralFinding[]>();
  for (const f of structural) byKind.set(f.kind, [...(byKind.get(f.kind) ?? []), f]);

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 border-b border-border px-6 py-4">
        <Icon name="bug" size={18} className="text-[var(--text-2)]" />
        <h1 className="text-[15px] font-[650]">Health</h1>
        <span className="text-[12px] text-[var(--text-3)]">
          ·{" "}
          {isLoading
            ? "checking…"
            : total === 0
              ? "no findings"
              : `${total} finding${total === 1 ? "" : "s"}`}
        </span>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        {error ? (
          <div className="p-10 text-center text-[13px] text-[var(--text-3)]">
            Couldn’t run the health checks. {(error as Error).message}
          </div>
        ) : isLoading ? (
          <div className="p-10 text-center text-[13px] text-[var(--text-3)]">Checking…</div>
        ) : total === 0 ? (
          <div className="p-10 text-center text-[13px] text-[var(--text-3)]">
            ✓ Nothing to fix. Every bead carries the sections its type requires, no
            dependency cycles, and no structural problems.
          </div>
        ) : (
          <div className="mx-auto flex max-w-3xl flex-col gap-5">
            {cycles.length > 0 && (
              <Section
                title="Dependency cycles"
                count={cycles.length}
                hint="Reported by `bd dep cycles`. A cycle means no bead in the loop can ever become ready."
              >
                <pre className="overflow-x-auto rounded-[8px] border border-border bg-[var(--surface-2)] p-3 text-[11.5px]">
                  {JSON.stringify(cycles, null, 2)}
                </pre>
              </Section>
            )}

            {lint.length > 0 && (
              <Section
                title="Missing template sections"
                count={lint.length}
                hint="From `bd lint`. A bead a fresh agent cannot work from `bd show` alone is a bead that will come back as a question."
              >
                {lint.map((f) => (
                  <Row
                    key={f.id}
                    id={f.id}
                    title={f.title}
                    detail={`Missing ${f.missing.join(", ")}`}
                    onOpen={openDetail}
                  />
                ))}
              </Section>
            )}

            {[...byKind.entries()].map(([kind, items]) => (
              <Section key={kind} title={FINDING_LABELS[kind]} count={items.length}>
                {items.map((f) => (
                  <Row
                    key={`${kind}:${f.id}`}
                    id={f.id}
                    title={f.title}
                    detail={f.detail}
                    onOpen={openDetail}
                  />
                ))}
              </Section>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function Section({
  title,
  count,
  hint,
  children,
}: {
  title: string;
  count: number;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-baseline gap-2">
        <h2 className="text-[13px] font-[650] text-[var(--text)]">{title}</h2>
        <span className="text-[12px] text-[var(--text-3)]">{count}</span>
      </div>
      {hint && <p className="text-[12px] text-[var(--text-3)]">{hint}</p>}
      <div className="flex flex-col gap-1.5">{children}</div>
    </section>
  );
}

function Row({
  id,
  title,
  detail,
  onOpen,
}: {
  id: string;
  title: string;
  detail: string;
  onOpen: (id: string) => void;
}) {
  return (
    <button
      onClick={() => onOpen(id)}
      className="flex flex-col items-start gap-0.5 rounded-[9px] border border-border bg-[var(--surface-2)] px-3 py-2 text-left hover:bg-[var(--surface-3)]"
    >
      <div className="flex items-center gap-2">
        <span className="font-mono text-[11.5px] text-[var(--text-3)]">{id}</span>
        <span className="text-[13px] text-[var(--text)]">{title}</span>
      </div>
      <span className="text-[12px] text-[var(--text-3)]">{detail}</span>
    </button>
  );
}

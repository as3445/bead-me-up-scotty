"use client";
import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useApp } from "@/components/app-context";
import { Icon } from "@/components/icons";
import { DescriptionContent } from "@/components/description-content";
import { api } from "@/lib/api-client";
import { matchesMemoryQuery, type Memory } from "@/lib/memories";

/**
 * `bd remember` memories — durable notes bd injects into every agent session at
 * prime time. Without this view they exist only behind a CLI command, which
 * makes the most reusable knowledge on a project the least visible.
 *
 * Writable: bd updates in place when a key already exists, so create and edit
 * are the same call.
 */
export function MemoriesView() {
  const { projectId } = useApp();
  const qc = useQueryClient();
  const [query, setQuery] = React.useState("");
  const [editing, setEditing] = React.useState<Memory | null>(null);
  const [creating, setCreating] = React.useState(false);

  const { data, isLoading, error } = useQuery({
    queryKey: ["memories", projectId],
    queryFn: () => api.memories(projectId),
  });

  const done = () => {
    qc.invalidateQueries({ queryKey: ["memories", projectId] });
    setEditing(null);
    setCreating(false);
  };

  const save = useMutation({
    mutationFn: ({ key, content }: Memory) => api.remember(projectId, key, content),
    onSuccess: done,
  });
  const remove = useMutation({
    mutationFn: (key: string) => api.forget(projectId, key),
    onSuccess: done,
  });

  const all = data?.memories ?? [];
  const shown = all.filter((m) => matchesMemoryQuery(m, query));

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 border-b border-border px-6 py-4">
        <Icon name="bot" size={18} className="text-[var(--text-2)]" />
        <h1 className="text-[15px] font-[650]">Memories</h1>
        <span className="text-[12px] text-[var(--text-3)]">
          · {isLoading ? "loading…" : `${all.length} stored`}
        </span>
        <div className="ml-auto flex items-center gap-2">
          <div className="flex h-8 items-center gap-2 rounded-[9px] border border-border bg-[var(--surface-2)] px-2.5">
            <Icon name="search" size={14} className="text-[var(--text-3)]" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search memories…"
              className="w-44 border-none bg-transparent text-[12.5px] text-[var(--text)] outline-none"
            />
          </div>
          <button
            onClick={() => {
              setCreating(true);
              setEditing({ key: "", content: "" });
            }}
            className="flex h-8 items-center gap-1.5 rounded-[9px] border border-border bg-[var(--surface-2)] px-2.5 text-[12.5px] font-medium text-[var(--text-2)] hover:bg-[var(--surface-3)]"
          >
            <Icon name="plus" size={14} />
            New
          </button>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        {error ? (
          <div className="p-10 text-center text-[13px] text-[var(--text-3)]">
            Couldn’t load memories. {(error as Error).message}
          </div>
        ) : isLoading ? (
          <div className="p-10 text-center text-[13px] text-[var(--text-3)]">Loading…</div>
        ) : all.length === 0 ? (
          <div className="p-10 text-center text-[13px] text-[var(--text-3)]">
            No memories yet. They are durable notes bd injects into every agent session —
            the CLI equivalent is <span className="font-mono">bd remember</span>.
          </div>
        ) : shown.length === 0 ? (
          <div className="p-10 text-center text-[13px] text-[var(--text-3)]">
            Nothing matches “{query}”.
          </div>
        ) : (
          <div className="mx-auto flex max-w-3xl flex-col gap-2">
            {shown.map((m) => (
              <article
                key={m.key}
                className="rounded-[9px] border border-border bg-[var(--surface-2)] px-3 py-2.5"
              >
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[12px] font-medium text-[var(--text)]">
                    {m.key}
                  </span>
                  <div className="ml-auto flex items-center gap-1">
                    <IconButton
                      icon="pencil"
                      title="Edit"
                      onClick={() => {
                        setCreating(false);
                        setEditing(m);
                      }}
                    />
                    <IconButton
                      icon="trash"
                      title="Forget"
                      disabled={remove.isPending}
                      onClick={() => {
                        if (confirm(`Forget "${m.key}"? This cannot be undone.`)) {
                          remove.mutate(m.key);
                        }
                      }}
                    />
                  </div>
                </div>
                <div className="mt-1 text-[13px] text-[var(--text-2)]">
                  <DescriptionContent text={m.content} projectId={projectId} />
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      {editing && (
        <Editor
          memory={editing}
          isNew={creating}
          pending={save.isPending}
          error={save.error ? (save.error as Error).message : undefined}
          existingKeys={all.map((m) => m.key)}
          onCancel={() => {
            setEditing(null);
            setCreating(false);
          }}
          onSave={(m) => save.mutate(m)}
        />
      )}
    </div>
  );
}

function IconButton({
  icon,
  title,
  onClick,
  disabled,
}: {
  icon: string;
  title: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      title={title}
      onClick={onClick}
      disabled={disabled}
      className="rounded-[7px] p-1 text-[var(--text-3)] hover:bg-[var(--surface-3)] hover:text-[var(--text)] disabled:opacity-40"
    >
      <Icon name={icon} size={14} />
    </button>
  );
}

function Editor({
  memory,
  isNew,
  pending,
  error,
  existingKeys,
  onCancel,
  onSave,
}: {
  memory: Memory;
  isNew: boolean;
  pending: boolean;
  error?: string;
  existingKeys: string[];
  onCancel: () => void;
  onSave: (m: Memory) => void;
}) {
  const [key, setKey] = React.useState(memory.key);
  const [content, setContent] = React.useState(memory.content);

  // Same rule the route enforces; checked here so the problem is visible before
  // a round trip rather than coming back as a 400.
  const keyOk = /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(key.trim());
  const collides = isNew && existingKeys.includes(key.trim());
  const canSave = keyOk && !collides && content.trim().length > 0 && !pending;

  return (
    <div className="border-t border-border bg-[var(--surface-2)] px-6 py-4">
      <div className="mx-auto flex max-w-3xl flex-col gap-2">
        <div className="flex items-center gap-2">
          <span className="text-[12px] font-medium text-[var(--text-2)]">
            {isNew ? "New memory" : `Editing ${memory.key}`}
          </span>
          <span className="text-[11.5px] text-[var(--text-3)]">
            {isNew ? "" : "· saving overwrites the stored content"}
          </span>
        </div>
        {isNew && (
          <input
            value={key}
            onChange={(e) => setKey(e.target.value)}
            placeholder="key-in-slug-form"
            autoFocus
            className="h-9 rounded-[9px] border border-border bg-[var(--surface)] px-2.5 font-mono text-[12.5px] text-[var(--text)] outline-none"
          />
        )}
        <textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          rows={6}
          placeholder="What should every future session know?"
          autoFocus={!isNew}
          className="resize-y rounded-[9px] border border-border bg-[var(--surface)] p-2.5 text-[13px] text-[var(--text)] outline-none"
        />
        {(error || (isNew && key && !keyOk) || collides) && (
          <p className="text-[12px] text-destructive">
            {error ??
              (collides
                ? `"${key.trim()}" already exists — edit it instead, or choose another key.`
                : "Key must be a slug: letters, digits, dot, underscore or dash.")}
          </p>
        )}
        <div className="flex items-center gap-2">
          <button
            disabled={!canSave}
            onClick={() => onSave({ key: key.trim(), content })}
            className="h-8 rounded-[9px] border border-border bg-[var(--surface-3)] px-3 text-[12.5px] font-medium text-[var(--text)] disabled:opacity-40"
          >
            {pending ? "Saving…" : "Save"}
          </button>
          <button
            onClick={onCancel}
            className="h-8 rounded-[9px] px-3 text-[12.5px] font-medium text-[var(--text-3)] hover:text-[var(--text)]"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

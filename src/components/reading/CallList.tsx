"use client";
import { useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import { CALL_COPY, auc, groupCalls, pct } from "@/lib/cardiosense/reading";
import type { Statement } from "@/lib/cardiosense/types";
import { cn } from "@/lib/utils";

type GroupKey = keyof typeof CALL_COPY;

const TONE: Record<GroupKey, { dot: string; bar: string; text: string; ring: string }> = {
  likely: { dot: "bg-[var(--call-likely)]", bar: "bg-[var(--call-likely)]", text: "text-[var(--call-likely)]", ring: "border-[color:var(--call-likely-line)]" },
  cantTell: { dot: "bg-[var(--call-unsure)]", bar: "bg-[var(--call-unsure)]", text: "text-[var(--call-unsure-ink)]", ring: "border-[color:var(--call-unsure-line)]" },
  unlikely: { dot: "bg-[var(--call-unlikely)]", bar: "bg-[var(--call-unlikely)]", text: "text-text-muted", ring: "border-border-dark" },
  uncalled: { dot: "bg-text-subtle", bar: "bg-text-subtle", text: "text-text-muted", ring: "border-border-dark" },
};

/** One statement: name, probability bar with the statement's own cut-off marked, and its test AUC. */
export function StatementRow({ s, group }: { s: Statement; group: GroupKey }) {
  const t = TONE[group];
  const p = Math.min(1, Math.max(0, s.probability));
  return (
    <li className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1.5 py-2.5">
      <div className="min-w-0">
        <span className="text-[15px] text-text leading-snug">{s.name}</span>
        <span className="ml-2 font-mono text-[11px] text-text-subtle align-middle">{s.code}</span>
      </div>
      <span className={cn("font-mono text-sm tabular-nums", t.text)}>{pct(s.probability)}</span>
      <div className="col-span-2 flex items-center gap-3">
        <div
          className="relative h-1.5 flex-1 rounded-full bg-surface-3"
          role="img"
          aria-label={`Probability ${pct(s.probability)}${s.threshold != null ? `, cut-off ${pct(s.threshold)}` : ""}`}
        >
          <div className={cn("absolute inset-y-0 left-0 rounded-full", t.bar)} style={{ width: `${Math.max(p * 100, 1.5)}%` }} />
          {s.threshold != null && (
            <div
              className="absolute -top-1 -bottom-1 w-px bg-text/60"
              style={{ left: `${Math.min(100, s.threshold * 100)}%` }}
              title={`Cut-off ${pct(s.threshold)}`}
            />
          )}
        </div>
        {s.test_auc != null && (
          <span className="shrink-0 font-mono text-[11px] text-text-subtle" title="How well this statement was recognised on held-out test ECGs (1 = perfect, 0.5 = chance)">
            AUC {auc(s.test_auc)}
          </span>
        )}
      </div>
    </li>
  );
}

function Group({ group, items, open: startOpen, limit }: { group: GroupKey; items: Statement[]; open: boolean; limit?: number }) {
  const [open, setOpen] = useState(startOpen);
  const [all, setAll] = useState(false);
  const id = useId();
  const copy = CALL_COPY[group];
  const t = TONE[group];
  if (!items.length) return null;
  const shown = all || !limit ? items : items.slice(0, limit);
  return (
    <section className={cn("rounded-2xl border bg-surface", t.ring)}>
      <button
        type="button"
        className="flex w-full items-center gap-3 px-5 py-4 text-left"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
      >
        <span className={cn("h-2.5 w-2.5 shrink-0 rounded-full", t.dot)} aria-hidden />
        <span className="font-display text-base font-semibold text-text">{copy.title}</span>
        <span className="font-mono text-sm text-text-subtle">{items.length}</span>
        <ChevronDown size={18} className={cn("ml-auto text-text-subtle transition-transform", open && "rotate-180")} aria-hidden />
      </button>
      <div id={id} hidden={!open} className="px-5 pb-4">
        <p className="mb-1 text-sm text-text-muted">{copy.hint}</p>
        <ul className="divide-y divide-border">
          {shown.map((s) => <StatementRow key={s.code} s={s} group={group} />)}
        </ul>
        {limit && items.length > limit && (
          <button type="button" className="mt-2 text-sm font-medium text-accent hover:underline" onClick={() => setAll((a) => !a)}>
            {all ? "Show fewer" : `Show all ${items.length}`}
          </button>
        )}
      </div>
    </section>
  );
}

/** The model's 71 statements in three honest groups. Likely is open; the rest are a click away. */
export function CallList({ statements }: { statements: Statement[] }) {
  const g = groupCalls(statements);
  const nothingLikely = g.likely.length === 0 && g.uncalled.length === 0;
  return (
    <div className="space-y-3">
      {nothingLikely && (
        <p className="rounded-2xl border border-border bg-surface-2 px-5 py-4 text-sm text-text-muted">
          Nothing was called likely. That is not the same as a normal ECG: look at the can&apos;t-tell group and the measurements.
        </p>
      )}
      <Group group="likely" items={g.likely} open />
      <Group group="uncalled" items={g.uncalled} open limit={10} />
      <Group group="cantTell" items={g.cantTell} open={g.likely.length === 0} limit={12} />
      <Group group="unlikely" items={g.unlikely} open={false} limit={12} />
    </div>
  );
}

"use client";
import { AlertTriangle, CheckCircle2, Info, Route, ShieldOff } from "lucide-react";
import {
  SCENARIO_COPY,
  auc,
  measurementRows,
  modelLabel,
  recordingFacts,
  splitNotes,
  statusCopy,
  type Tone,
} from "@/lib/cardiosense/reading";
import type { Analysis, Diagnosis, Inspection, MeasuredFinding, Measurements, Quality } from "@/lib/cardiosense/types";
import { cn } from "@/lib/utils";

export function Panel({ title, aside, children, className }: {
  title: string; aside?: React.ReactNode; children: React.ReactNode; className?: string;
}) {
  return (
    <section className={cn("rounded-2xl border border-border bg-surface p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)]", className)}>
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h3 className="font-display text-[15px] font-semibold text-text">{title}</h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

const TONE_STYLE: Record<Tone, { box: string; icon: React.ElementType; iconClass: string }> = {
  ok: { box: "border-emerald-200 bg-emerald-50/60", icon: CheckCircle2, iconClass: "text-emerald-700" },
  caution: { box: "border-amber-200 bg-amber-50/70", icon: AlertTriangle, iconClass: "text-amber-700" },
  refused: { box: "border-rose-200 bg-rose-50/70", icon: ShieldOff, iconClass: "text-rose-700" },
  neutral: { box: "border-border-dark bg-surface-2", icon: Info, iconClass: "text-text-muted" },
};

/** What happened to this ECG: read, read with cautions, or not read, and by which model. */
export function StatusHeader({ d }: { d: Diagnosis }) {
  const s = statusCopy(d);
  const st = TONE_STYLE[s.tone];
  const Icon = st.icon;
  const expected = d.leads?.test_macro_auc;
  return (
    <div className={cn("rounded-2xl border px-5 py-4", st.box)} role="status">
      <div className="flex items-start gap-3">
        <Icon size={22} className={cn("mt-0.5 shrink-0", st.iconClass)} aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="font-display text-lg font-semibold text-text">{s.title}</p>
          <p className="text-sm text-text-muted">{s.detail}</p>
          {d.model && (
            <p className="mt-2 text-sm text-text-muted">
              Read by <span className="font-medium text-text">{modelLabel(d.model.name)}</span>
              <span className="font-mono text-xs text-text-subtle"> v{d.model.version}</span>
              {d.leads && (
                <>
                  {" "}from {SCENARIO_COPY[d.leads.scenario] ?? d.leads.scenario}
                  {expected != null && (
                    <>; on test ECGs like this one it scored a macro AUC of <span className="font-mono text-text">{auc(expected)}</span></>
                  )}
                </>
              )}
              .
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

/** Routing is a choice of model, not a warning: shown as a quiet explanation. */
export function RoutingNote({ d }: { d: Diagnosis }) {
  const { routing } = splitNotes(d);
  if (!d.routing || !routing) return null;
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-sky-200 bg-sky-50/60 px-5 py-3.5 text-sm text-text-muted">
      <Route size={18} className="mt-0.5 shrink-0 text-sky-700" aria-hidden />
      <p>
        <span className="font-medium text-text">Read by the wander-trained models. </span>
        {routing}
      </p>
    </div>
  );
}

export function NotesPanel({ notes, title = "Notes" }: { notes: string[]; title?: string }) {
  if (!notes.length) return null;
  return (
    <Panel title={title}>
      <ul className="space-y-2 text-sm text-text-muted">
        {notes.map((n, i) => (
          <li key={i} className="flex gap-2.5">
            <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" aria-hidden />
            <span>{n}</span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

export function MeasurementsPanel({ m, sex }: { m: Measurements; sex?: string | null }) {
  if (!m.ok) {
    return (
      <Panel title="Measurements">
        <p className="text-sm text-text-muted">{m.reason || "Measurements could not be computed for this recording."}</p>
      </Panel>
    );
  }
  const rows = measurementRows(m, sex);
  const learned = m.delineation?.mode && m.delineation.mode !== "classical";
  return (
    <Panel
      title="Measurements"
      aside={m.beats != null && <span className="text-xs text-text-subtle">{m.beats} beats</span>}
    >
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
        {rows.map((r) => (
          <div key={r.key} className="min-w-0">
            <dt className="text-xs text-text-subtle">{r.label}</dt>
            <dd className="flex items-baseline gap-1">
              <span className={cn("font-mono text-xl tabular-nums", r.outside ? "text-[var(--call-unsure-ink)]" : "text-text")}>
                {r.value}
              </span>
              <span className="text-xs text-text-muted">{r.unit}</span>
              {r.plusMinus && <span className="font-mono text-[11px] text-text-subtle" title="Spread of the wave boundaries between beats">{r.plusMinus}</span>}
            </dd>
            <dd className="text-[11px] text-text-subtle">
              usual {r.usual}
              {r.source && ` · ${r.source === "learned" ? "learned boundaries" : "classical method"}`}
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 text-xs text-text-subtle">
        {learned
          ? "Intervals come from wave boundaries found by a model trained for it (median error against the GE 12SL program on PTB-XL: QT 3.8 ms, QRS 2.6 ms, PR 3.6 ms), with the classical method wherever that model can't run."
          : "Intervals come from the classical method."}{" "}
        Usual ranges are adult resting values, for orientation only.
      </p>
      {!!m.check?.length && <NotesList items={m.check} />}
    </Panel>
  );
}

function NotesList({ items }: { items: string[] }) {
  return (
    <ul className="mt-3 space-y-1 text-xs text-[var(--call-unsure-ink)]">
      {items.map((c, i) => <li key={i}>{c}</li>)}
    </ul>
  );
}

/** Findings defined by a measurement: a stated rule, next to the model's reading and never instead of it. */
export function FindingsPanel({ findings }: { findings: MeasuredFinding[] }) {
  return (
    <Panel title="Found by measurement">
      {findings.length === 0 ? (
        <p className="text-sm text-text-muted">
          None of the measured rules apply (first-degree AV block, fast or slow rate, wide QRS, long QTc).
        </p>
      ) : (
        <ul className="space-y-3">
          {findings.map((f) => (
            <li key={f.code}>
              <p className="text-[15px] text-text">
                {f.name} <span className="font-mono text-sm text-[var(--call-unsure-ink)]">{f.value}</span>
              </p>
              <p className="text-xs text-text-subtle">Rule: {f.definition}{f.caveat ? `. ${f.caveat}.` : ""}</p>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

const VERDICT: Record<Quality["verdict"], { label: string; cls: string }> = {
  good: { label: "Good", cls: "bg-emerald-100 text-emerald-800" },
  usable: { label: "Usable", cls: "bg-amber-100 text-amber-900" },
  unreadable: { label: "Unreadable", cls: "bg-rose-100 text-rose-800" },
};

export function QualityPanel({ q }: { q: Quality }) {
  const v = VERDICT[q.verdict] ?? { label: q.verdict, cls: "bg-surface-3 text-text" };
  const problems = Object.entries(q.problems);
  return (
    <Panel title="Recording quality" aside={<span className={cn("rounded-full px-2.5 py-0.5 text-xs font-medium", v.cls)}>{v.label}</span>}>
      {problems.length === 0 ? (
        <p className="text-sm text-text-muted">No lead has a quality problem.</p>
      ) : (
        <ul className="space-y-1.5 text-sm">
          {problems.map(([lead, issues]) => (
            <li key={lead} className="flex gap-3">
              <span className="w-10 shrink-0 font-mono text-text">{lead}</span>
              <span className="text-text-muted">{issues.join(", ")}</span>
            </li>
          ))}
        </ul>
      )}
      {(q.not_recorded.length > 0 || q.partly_recorded.length > 0) && (
        <p className="mt-3 text-sm text-text-muted">
          {q.not_recorded.length > 0 && <>Not recorded: <span className="font-mono">{q.not_recorded.join(", ")}</span>. </>}
          {q.partly_recorded.length > 0 && <>Partly recorded: <span className="font-mono">{q.partly_recorded.join(", ")}</span>.</>}
        </p>
      )}
      {q.noise_check !== "full" && (
        <p className="mt-3 text-xs text-[var(--call-unsure-ink)]">
          {q.noise_check === "none"
            ? "Recorded below 100 Hz: noise could not be checked at all."
            : "Recorded below 250 Hz: the noise check could not see all kinds of noise."}
        </p>
      )}
    </Panel>
  );
}

export function RecordingPanel({ a }: { a: Inspection }) {
  const f = recordingFacts(a);
  const s = a.summary;
  const age = a.patient.age != null && a.patient.age !== "" ? String(a.patient.age).replace(/\.0$/, "") : null;
  return (
    <Panel title="Recording">
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
        <dt className="text-text-subtle">Format</dt><dd className="text-text">{f.source}</dd>
        <dt className="text-text-subtle">Length</dt><dd className="font-mono text-text">{f.seconds}</dd>
        <dt className="text-text-subtle">Sampling rate</dt><dd className="font-mono text-text">{f.fs}</dd>
        <dt className="text-text-subtle">Leads</dt><dd className="font-mono text-text">{f.leads}</dd>
        {(age || a.patient.sex) && (
          <>
            <dt className="text-text-subtle">From the file</dt>
            <dd className="text-text">{[age && `age ${age}`, a.patient.sex].filter(Boolean).join(", ")}</dd>
          </>
        )}
      </dl>
      {s.leads_missing.length > 0 && <p className="mt-3 text-sm text-text-muted">Missing: <span className="font-mono">{s.leads_missing.join(", ")}</span></p>}
      {s.leads_derived.length > 0 && (
        <p className="mt-1 text-sm text-text-muted">Worked out from the others: <span className="font-mono">{s.leads_derived.join(", ")}</span></p>
      )}
      {s.notes.length > 0 && (
        <ul className="mt-3 space-y-1 text-xs text-text-muted">{s.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>
      )}
    </Panel>
  );
}

export function LimitsPanel({ a }: { a: Analysis }) {
  const limits = a.diagnosis.limitations ?? [];
  return (
    <section className="rounded-2xl border border-border bg-surface-2 px-5 py-4 text-sm text-text-muted">
      <p className="font-medium text-text">{a.intended_use || "Research demonstration. Not a medical device."}</p>
      {limits.length > 0 && (
        <ul className="mt-2 list-disc space-y-1 pl-5">{limits.map((l, i) => <li key={i}>{l}</li>)}</ul>
      )}
    </section>
  );
}

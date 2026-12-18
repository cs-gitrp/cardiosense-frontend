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
import type { MeasurementRow } from "@/lib/cardiosense/reading";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n/useT";
import { useLens } from "@/lib/prefs/useLens";
import { MEASURE_FIELD } from "@/lib/guide/highlight";

export function Panel({ title, aside, children, className }: {
  title: string; aside?: React.ReactNode; children: React.ReactNode; className?: string;
}) {
  return (
    <section className={cn("panel p-5", className)}>
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h3 className="font-display text-[15px] font-semibold text-ink">{title}</h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

const TONE_STYLE: Record<Tone, { box: string; icon: React.ElementType; iconClass: string }> = {
  ok: { box: "border-line bg-ok-soft", icon: CheckCircle2, iconClass: "text-ok" },
  caution: { box: "border-[color:var(--call-unsure-line)] bg-unsure-soft", icon: AlertTriangle, iconClass: "text-unsure" },
  refused: { box: "border-[color:var(--heart-line)] bg-heart-soft", icon: ShieldOff, iconClass: "text-heart" },
  neutral: { box: "border-line-strong bg-surface-2", icon: Info, iconClass: "text-ink-2" },
};

/** What happened to this ECG: read, read with cautions, or not read, and by which model, told by the lens. */
export function StatusHeader({ d }: { d: Diagnosis }) {
  const t = useT();
  const lens = useLens();
  const s = statusCopy(d);
  const st = TONE_STYLE[s.tone];
  const Icon = st.icon;
  const expected = d.leads?.test_macro_auc;
  const title = d.status === "ok" ? t("reading.status.ok") : d.status === "caution" ? t("reading.status.caution")
    : d.status === "refused" ? t("reading.status.refused") : s.title;
  // the server's reason is shown as written (it is not translated, so nothing in it can change)
  const detail = d.status === "ok" ? t("reading.status.okDetail") : d.status === "caution" ? t("reading.status.cautionDetail")
    : s.detail;
  return (
    <div className={cn("rounded-[14px] border px-5 py-4", st.box)} role="status">
      <div className="flex items-start gap-3">
        <Icon size={22} className={cn("mt-0.5 shrink-0", st.iconClass)} aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="font-display text-lg font-semibold text-ink">{title}</p>
          <p className="text-sm text-ink-2">{detail}</p>
          {d.model && (
            <p className="mt-2 text-sm text-ink-2">
              {t("reading.status.readBy")} <span className="font-medium text-ink">{modelLabel(d.model.name)}</span>
              {lens === "clinician" ? (
                <>
                  <span className="font-mono text-xs text-ink-3"> v{d.model.version}</span>
                  {d.leads && (
                    <>
                      {" "}from {SCENARIO_COPY[d.leads.scenario] ?? d.leads.scenario}
                      {expected != null && <>; test macro AUC on recordings like this <span className="font-mono text-ink">{auc(expected)}</span></>}
                    </>
                  )}
                  .
                </>
              ) : (
                <>
                  {d.leads && d.leads.scenario !== "full" && <> from {SCENARIO_COPY[d.leads.scenario] ?? d.leads.scenario}</>}
                  .{" "}
                  {lens === "learner" && expected != null ? t("reading.status.learnerScore", { auc: auc(expected) }) : t("reading.status.meScore")}{" "}
                  <Link href="/evidence" className="font-medium text-heart hover:underline">{t("reading.status.howGood")}</Link>
                </>
              )}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

/** Routing is a choice of model, not a warning: shown as a quiet explanation. */
export function RoutingNote({ d }: { d: Diagnosis }) {
  const t = useT();
  const { routing } = splitNotes(d);
  if (!d.routing || !routing) return null;
  return (
    <div className="flex items-start gap-3 rounded-[14px] border border-line bg-surface-2 px-5 py-3.5 text-sm text-ink-2">
      <Route size={18} className="mt-0.5 shrink-0 text-ink-2" aria-hidden />
      <p>
        <span className="font-medium text-ink">{t("reading.routed")} </span>
        {routing}
      </p>
    </div>
  );
}

export function NotesPanel({ notes, title = "Notes" }: { notes: string[]; title?: string }) {
  if (!notes.length) return null;
  return (
    <Panel title={title}>
      <ul className="space-y-2 text-sm text-ink-2">
        {notes.map((n, i) => (
          <li key={i} className="flex gap-2.5">
            <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-unsure-mark" aria-hidden />
            <span>{n}</span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

export function MeasurementsPanel({ m, sex }: { m: Measurements; sex?: string | null }) {
  const t = useT();
  const lens = useLens();
  if (!m.ok) {
    return (
      <Panel title={t("measure.title")}>
        <p className="text-sm text-ink-2">{m.reason || t("measure.unavailable")}</p>
      </Panel>
    );
  }
  // Me: the five numbers people are given, one QTc (Fridericia, the better rate correction). Learner adds the axis
  // and raw QT. Clinician: everything, both QTc formulas, spread and method.
  const keep: Record<string, string[]> = {
    me: ["hr", "pr", "qrs", "qtcf"],
    learner: ["hr", "pr", "qrs", "qt", "qtcf", "axis"],
    clinician: ["hr", "pr", "qrs", "qt", "qtcb", "qtcf", "axis"],
  };
  const rows = measurementRows(m, sex).filter((r) => keep[lens].includes(r.key));
  const learned = m.delineation?.mode && m.delineation.mode !== "classical";
  const usual = (r: MeasurementRow) =>
    r.range.kind === "under" ? t("measure.usual", { range: t("measure.under", { n: r.range.n }) })
      : r.range.kind === "rate" ? t("measure.dependsOnRate") : t("measure.usual", { range: r.range.text });
  const label = (r: MeasurementRow) => (lens === "clinician" && r.key === "qtcf" ? r.label : t(`measure.${r.key as "hr"}.label`));
  return (
    <Panel title={t("measure.title")} aside={m.beats != null && <span className="text-xs text-ink-3">{t("measure.beats", { n: m.beats })}</span>}>
      <dl className={cn("grid gap-x-4 gap-y-3", lens === "me" ? "grid-cols-2" : "grid-cols-2 sm:grid-cols-3")}>
        {rows.map((r) => (
          <div key={r.key} className="min-w-0" data-guide-field={MEASURE_FIELD[r.key]}>
            <dt className="text-xs text-ink-3">{label(r)}</dt>
            <dd className="flex items-baseline gap-1">
              <span className={cn("font-mono text-xl tabular-nums", r.outside ? "text-unsure" : "text-ink")}>{r.value}</span>
              <span className="text-xs text-ink-2">{r.unit}</span>
              {lens === "clinician" && r.plusMinus && <span className="font-mono text-[11px] text-ink-3" title="Spread of the wave boundaries between beats">{r.plusMinus}</span>}
            </dd>
            {lens === "me" ? (
              <dd className="text-[12px] leading-snug text-ink-3">
                <span className={r.outside ? "text-unsure" : undefined}>{r.range.kind === "rate" ? usual(r) : r.outside ? t("measure.outRange") : t("measure.inRange")}</span>
                <span className="block">{t(`measure.${r.key as "hr"}.meaning`)}</span>
              </dd>
            ) : (
              <dd className="text-[11px] text-ink-3">
                {usual(r)}
                {lens === "clinician" && r.source && ` · ${r.source === "learned" ? t("measure.learned") : t("measure.classical")}`}
              </dd>
            )}
          </div>
        ))}
      </dl>
      {lens !== "me" && (
        <p className="mt-4 text-xs text-ink-3">
          {lens === "clinician" && <>{learned ? t("measure.footLearned") : t("measure.footClassical")} </>}
          {t("measure.footRanges")}
        </p>
      )}
      {!!m.check?.length && <NotesList items={m.check} />}
    </Panel>
  );
}

function NotesList({ items }: { items: string[] }) {
  return (
    <ul className="mt-3 space-y-1 text-xs text-unsure">
      {items.map((c, i) => <li key={i}>{c}</li>)}
    </ul>
  );
}

/** Findings defined by a measurement: a stated rule, next to the model's reading and never instead of it. */
export function FindingsPanel({ findings }: { findings: MeasuredFinding[] }) {
  const t = useT();
  const lens = useLens();
  return (
    <Panel title={t("found.title")}>
      {findings.length === 0 ? (
        <p className="text-sm text-ink-2">{t("found.none")}</p>
      ) : (
        <ul className="space-y-3">
          {findings.map((f) => (
            <li key={f.code}>
              <p className="text-[15px] text-ink">{f.name} <span className="font-mono text-sm text-unsure">{f.value}</span></p>
              {lens !== "me" && <p className="text-xs text-ink-3">{t("found.rule")}: {f.definition}{f.caveat ? `. ${f.caveat}.` : ""}</p>}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

const VERDICT: Record<Quality["verdict"], string> = {
  good: "bg-ok-soft text-ok",
  usable: "bg-unsure-soft text-unsure",
  unreadable: "bg-heart-soft text-heart",
};

export function QualityPanel({ q }: { q: Quality }) {
  const t = useT();
  const label = q.verdict in VERDICT ? t(`quality.${q.verdict}`) : q.verdict;
  const problems = Object.entries(q.problems);
  return (
    <Panel title={t("quality.title")} aside={<span className={cn("rounded-full px-2.5 py-0.5 text-xs font-medium", VERDICT[q.verdict] ?? "bg-surface-3 text-ink")}>{label}</span>}>
      {problems.length === 0 ? (
        <p className="text-sm text-ink-2">{t("quality.noProblem")}</p>
      ) : (
        <ul className="space-y-1.5 text-sm">
          {problems.map(([lead, issues]) => (
            <li key={lead} className="flex gap-3">
              <span className="w-10 shrink-0 font-mono text-ink">{lead}</span>
              <span className="text-ink-2">{issues.join(", ")}</span>
            </li>
          ))}
        </ul>
      )}
      {(q.not_recorded.length > 0 || q.partly_recorded.length > 0) && (
        <p className="mt-3 text-sm text-ink-2">
          {q.not_recorded.length > 0 && <>{t("quality.notRecorded")}: <span className="font-mono">{q.not_recorded.join(", ")}</span>. </>}
          {q.partly_recorded.length > 0 && <>{t("quality.partlyRecorded")}: <span className="font-mono">{q.partly_recorded.join(", ")}</span>.</>}
        </p>
      )}
      {q.noise_check !== "full" && (
        <p className="mt-3 text-xs text-unsure">{q.noise_check === "none" ? t("quality.noNoiseCheck") : t("quality.partialNoiseCheck")}</p>
      )}
    </Panel>
  );
}

export function RecordingPanel({ a }: { a: Inspection }) {
  const t = useT();
  const f = recordingFacts(a);
  const s = a.summary;
  const age = a.patient.age != null && a.patient.age !== "" ? String(a.patient.age).replace(/\.0$/, "") : null;
  return (
    <Panel title={t("recording.title")}>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
        <dt className="text-ink-3">{t("recording.format")}</dt><dd className="text-ink">{f.source}</dd>
        <dt className="text-ink-3">{t("recording.length")}</dt><dd className="font-mono text-ink">{f.seconds}</dd>
        <dt className="text-ink-3">{t("recording.rate")}</dt><dd className="font-mono text-ink">{f.fs}</dd>
        <dt className="text-ink-3">{t("recording.leads")}</dt><dd className="font-mono text-ink">{f.leads}</dd>
        {(age || a.patient.sex) && (
          <>
            <dt className="text-ink-3">{t("recording.fromFile")}</dt>
            <dd className="text-ink">{[age && t("recording.age", { n: age }), a.patient.sex].filter(Boolean).join(", ")}</dd>
          </>
        )}
      </dl>
      {s.leads_missing.length > 0 && <p className="mt-3 text-sm text-ink-2">{t("recording.missing")}: <span className="font-mono">{s.leads_missing.join(", ")}</span></p>}
      {s.leads_derived.length > 0 && <p className="mt-1 text-sm text-ink-2">{t("recording.derived")}: <span className="font-mono">{s.leads_derived.join(", ")}</span></p>}
      {s.notes.length > 0 && <ul className="mt-3 space-y-1 text-xs text-ink-2">{s.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>}
    </Panel>
  );
}

export function LimitsPanel({ a }: { a: Analysis }) {
  const t = useT();
  const limits = a.diagnosis.limitations ?? [];
  return (
    <section className="rounded-[14px] border border-line bg-surface-2 px-5 py-4 text-sm text-ink-2">
      <p className="font-medium text-ink">{a.intended_use || "Research demonstration. Not a medical device."}</p>
      {limits.length > 0 && (
        <ul className="mt-2 list-disc space-y-1 pl-5">{limits.map((l, i) => <li key={i}>{l}</li>)}</ul>
      )}
      <p className="mt-2"><Link href="/limits" className="font-medium text-heart hover:underline">{t("footer.limits")}</Link></p>
    </section>
  );
}

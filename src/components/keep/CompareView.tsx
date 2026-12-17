"use client";
import { ArrowDown, ArrowUp, CheckCircle2, Info, Minus } from "lucide-react";
import { modelLabel, pct } from "@/lib/cardiosense/reading";
import type { Analysis, Call } from "@/lib/cardiosense/types";
import { HR_CHANGE_BPM, compareReadings, type CallMove, type MeasureChange } from "@/lib/keep/compare";
import { leadPath } from "@/lib/keep/paper";
import type { ReadingMeta } from "@/lib/keep/types";
import { useT } from "@/lib/i18n/useT";
import { useLens } from "@/lib/prefs/useLens";
import { cn } from "@/lib/utils";
import { useStatusText, useWhen } from "./Timeline";

type Side = { meta: ReadingMeta; analysis: Analysis };

const BY_LENS: Record<string, string[]> = {
  me: ["hr", "pr", "qrs", "qtcf"],
  learner: ["hr", "pr", "qrs", "qt", "qtcf", "axis"],
  clinician: ["hr", "pr", "qrs", "qt", "qtcb", "qtcf", "axis"],
};

const r0 = (v: number | null) => (v == null ? "–" : Math.round(v).toString());
const signed = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : "±"}${Math.abs(Math.round(v))}`;

function Strip({ a, label }: { a: Analysis; label: string }) {
  const col = a.display.leads.findIndex((l) => l.toLowerCase() === "ii");
  const d = col >= 0 ? leadPath(a.display, col, 0, 10, 0, 25) : "";
  const grid: string[] = [];
  for (let x = 0; x <= 250; x += 5) grid.push(`M${x} 0V40`);
  for (let y = 0; y <= 40; y += 5) grid.push(`M0 ${y}H250`);
  return (
    <figure className="min-w-0">
      <figcaption className="mb-1 text-xs text-ink-3">{label}</figcaption>
      <svg viewBox="0 0 250 40" className="block h-auto w-full rounded-[8px] bg-surface" role="img" aria-label={label}>
        <path d={grid.join("")} stroke="var(--heart-line)" strokeWidth={0.15} fill="none" />
        {d && <path d={d} stroke="var(--ink)" strokeWidth={0.35} fill="none" strokeLinejoin="round" />}
      </svg>
    </figure>
  );
}

function Verdict({ m }: { m: MeasureChange }) {
  const t = useT();
  const lens = useLens();
  const unit = m.unit;
  if (m.verdict === "up" || m.verdict === "down") {
    const Icon = m.verdict === "up" ? ArrowUp : ArrowDown;
    return (
      <span className="inline-flex items-center gap-1 font-medium text-ink">
        <Icon size={15} aria-hidden className="text-heart" />
        {lens === "me" ? t(m.verdict === "up" ? "keep.compare.upMe" : "keep.compare.downMe")
          : t(m.verdict === "up" ? "keep.compare.up" : "keep.compare.down", { d: Math.abs(Math.round(m.diff!)), unit })}
      </span>
    );
  }
  if (m.verdict === "same") {
    return (
      <span className="inline-flex items-center gap-1 text-ink-2">
        <Minus size={15} aria-hidden className="text-ink-3" />
        {lens === "clinician" && m.threshold != null && m.diff != null
          ? t("keep.compare.within", { d: signed(m.diff), unit, t: m.key === "hr" ? m.threshold : Math.round(m.threshold) })
          : t("keep.compare.same")}
      </span>
    );
  }
  return (
    <span className="text-ink-3">
      {m.verdict === "missing" ? t("keep.compare.missing") : t("keep.compare.uncallable")}
      {lens === "clinician" && m.verdict === "uncallable" && m.diff != null && <span className="font-mono text-xs"> ({signed(m.diff)} {unit})</span>}
    </span>
  );
}

function Moves({ title, items, tone }: { title: string; items: CallMove[]; tone: "heart" | "plain" }) {
  const lens = useLens();
  if (!items.length) return null;
  return (
    <div>
      <h3 className="label-mono mb-1.5">{title}</h3>
      <ul className="space-y-1">
        {items.map((s) => (
          <li key={s.code} className={cn("flex items-baseline justify-between gap-3 rounded-[10px] border px-3 py-2 text-sm",
            tone === "heart" ? "border-[color:var(--heart-line)] bg-heart-soft" : "border-line bg-surface")}>
            <span className="min-w-0 text-ink">{s.name}{lens === "clinician" && <span className="ml-2 font-mono text-[11px] text-ink-3">{s.code}</span>}</span>
            {lens !== "me" && <span className="shrink-0 font-mono text-xs text-ink-2">{pct(s.pa)} → {pct(s.pb)}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Two readings, earlier on the left: measurements with arrows, findings that came or went, and a plain verdict. */
export function CompareView({ earlier, later }: { earlier: Side; later: Side }) {
  const t = useT();
  const lens = useLens();
  const when = useWhen();
  const status = useStatusText();
  const c = compareReadings(earlier.analysis, later.analysis);
  const rows = c.measures.filter((m) => BY_LENS[lens].includes(m.key));
  const f = c.findings;
  const callWord = (x: Call | null) => (x === "likely" ? t("keep.compare.likely") : x === "unlikely" ? t("keep.compare.unlikely") : x === "can't tell" ? t("keep.compare.cantTell") : t("keep.compare.noCall"));
  const label = (k: string) => (lens === "clinician" && k === "qtcf" ? "QTc (Fridericia)" : t(`measure.${k as "hr"}.label`));
  const ma = earlier.analysis.diagnosis.model, mb = later.analysis.diagnosis.model;
  const bases = new Set(rows.map((r) => r.basis));

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2">
        {[{ s: earlier, k: "keep.compare.earlier" as const }, { s: later, k: "keep.compare.later" as const }].map(({ s, k }) => (
          <div key={s.meta.id} className="panel min-w-0 p-4">
            <p className="label-mono">{t(k)}</p>
            <p className="mt-1 break-words font-display font-semibold text-ink">{s.meta.title}</p>
            <p className="text-sm text-ink-2">{when(s.meta)} · {status(s.meta.summary.status)}</p>
          </div>
        ))}
      </div>

      {c.nothingImportant ? (
        <div role="status" className="flex items-start gap-3 rounded-[14px] border border-line bg-surface-2 px-5 py-4">
          <CheckCircle2 size={20} className="mt-0.5 shrink-0 text-ink-2" aria-hidden />
          <div><p className="font-display text-lg font-semibold text-ink">{t("keep.compare.nothingTitle")}</p><p className="text-sm text-ink-2">{t("keep.compare.nothingBody")}</p></div>
        </div>
      ) : !f.comparable ? (
        <div role="status" className="rounded-[14px] border border-line bg-surface-2 px-5 py-4">
          <p className="font-display text-lg font-semibold text-ink">{t("keep.compare.partialTitle")}</p>
          <p className="text-sm text-ink-2">{f.reason === "notRead" ? t("keep.compare.notRead") : t("keep.compare.uncalled")}</p>
        </div>
      ) : (
        <div role="status" className="rounded-[14px] border border-[color:var(--call-unsure-line)] bg-unsure-soft px-5 py-4">
          <p className="font-display text-lg font-semibold text-ink">{t("keep.compare.changedTitle")}</p>
          <p className="text-sm text-ink-2">{t("keep.compare.changedBody")}</p>
        </div>
      )}

      {!c.sameModel && ma && mb && (
        <p className="flex items-start gap-2 text-sm text-ink-2"><Info size={16} className="mt-0.5 shrink-0 text-ink-3" aria-hidden />
          {t("keep.compare.differentModels", { a: modelLabel(ma.name), b: modelLabel(mb.name) })}</p>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <section aria-labelledby="cmp-m" className="panel min-w-0 p-5">
          <h2 id="cmp-m" className="font-display text-lg font-semibold text-ink">{t("keep.compare.measurements")}</h2>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-ink-3">
                  <th className="py-1.5 pr-2 font-medium">{t("keep.compare.measure")}</th>
                  <th className="py-1.5 pr-2 font-medium">{t("keep.compare.earlier")}</th>
                  <th className="py-1.5 pr-2 font-medium">{t("keep.compare.later")}</th>
                  <th className="py-1.5 font-medium">{t("keep.compare.change")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((m) => (
                  <tr key={m.key} data-key={m.key} data-verdict={m.verdict}>
                    <td className="py-2 pr-2 text-ink-2">{label(m.key)}</td>
                    <td className="py-2 pr-2 font-mono tabular-nums text-ink">{r0(m.a)} <span className="text-xs text-ink-3">{m.unit}</span></td>
                    <td className="py-2 pr-2 font-mono tabular-nums text-ink">{r0(m.b)} <span className="text-xs text-ink-3">{m.unit}</span></td>
                    <td className="py-2"><Verdict m={m} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-3 space-y-1.5 text-xs text-ink-3">
            {lens === "me" ? <p>{t("keep.compare.meHow")}</p> : (
              <>
                {bases.has("uncertainty") && <p>{t("keep.compare.basisUncertainty")}</p>}
                {bases.has("propagated") && <p>{t("keep.compare.basisPropagated")}</p>}
                {bases.has("rateRule") && <p>{t("keep.compare.basisRate", { t: HR_CHANGE_BPM })}</p>}
                {bases.has("none") && <p>{t("keep.compare.basisNone")}</p>}
              </>
            )}
          </div>
        </section>

        <section aria-labelledby="cmp-f" className="panel min-w-0 space-y-4 p-5">
          <h2 id="cmp-f" className="font-display text-lg font-semibold text-ink">{t("keep.compare.findings")}</h2>
          {!f.comparable ? (
            <p className="text-sm text-ink-2">{f.reason === "notRead" ? t("keep.compare.notRead") : t("keep.compare.uncalled")}</p>
          ) : (
            <>
              {!f.appeared.length && !f.disappeared.length && <p className="text-sm text-ink-2">{t("keep.compare.noneMoved")}</p>}
              <Moves title={t("keep.compare.appeared")} items={f.appeared} tone="heart" />
              <Moves title={t("keep.compare.disappeared")} items={f.disappeared} tone="plain" />
              <Moves title={t("keep.compare.stayed")} items={f.stayed} tone="plain" />
              {f.unsure.length > 0 && (
                <details className="rounded-[10px] border border-line px-3 py-2">
                  <summary className="cursor-pointer text-sm font-medium text-ink">{t("keep.compare.unsureTitle")} <span className="font-mono text-ink-3">{f.unsure.length}</span></summary>
                  <p className="mt-1 text-xs text-ink-3">{t("keep.compare.unsureHint")}</p>
                  <ul className="mt-2 divide-y divide-line">
                    {f.unsure.map((s) => (
                      <li key={s.code} className="flex items-baseline justify-between gap-3 py-1.5 text-sm">
                        <span className="min-w-0 text-ink">{s.name}</span>
                        <span className="shrink-0 text-xs text-ink-2">{callWord(s.from)} → {callWord(s.to)}{lens !== "me" && <span className="font-mono"> ({pct(s.pa)} → {pct(s.pb)})</span>}</span>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </>
          )}
        </section>
      </div>

      <section aria-labelledby="cmp-t" className="panel space-y-3 p-5">
        <div>
          <h2 id="cmp-t" className="font-display text-lg font-semibold text-ink">{t("keep.compare.traces")}</h2>
          <p className="text-xs text-ink-3">{t("keep.compare.tracesHint")}</p>
        </div>
        <Strip a={earlier.analysis} label={`${t("keep.compare.earlier")} · ${earlier.meta.title}`} />
        <Strip a={later.analysis} label={`${t("keep.compare.later")} · ${later.meta.title}`} />
      </section>
    </div>
  );
}

"use client";
/** What changed between two readings of one person, answer first: the verdict, the two days' typical beats laid over each
 *  other, every measurement on one ruler, and the findings as they moved from one date to the other. What may be called
 *  a change is decided in lib/keep/compare.ts; nothing here says good or bad. */
import { callWord } from "@/lib/cardiosense/words";
import { useMemo } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, Info, Minus } from "lucide-react";
import { modelLabel, pct } from "@/lib/cardiosense/reading";
import type { Analysis, Call } from "@/lib/cardiosense/types";
import { HR_CHANGE_BPM, compareReadings, type CallMove, type MeasureChange } from "@/lib/keep/compare";
import { leadPath } from "@/lib/keep/paper";
import { dateKey } from "@/lib/keep/store";
import type { ReadingMeta } from "@/lib/keep/types";
import { useT } from "@/lib/i18n/useT";
import { useLens } from "@/lib/prefs/useLens";
import { gapText } from "./ago";
import { Sheets } from "./Sheets";
import { useOwnName, useStatusText, useWhen } from "./Timeline";
import { formatDay } from "./useKeep";
import "./compare.css";

type Side = { meta: ReadingMeta; analysis: Analysis };

const BY_LENS: Record<string, string[]> = {
  me: ["hr", "pr", "qrs", "qtcf"],
  learner: ["hr", "pr", "qrs", "qt", "qtcf", "axis"],
  clinician: ["hr", "pr", "qrs", "qt", "qtcb", "qtcf", "axis"],
};

const r0 = (v: number | null) => (v == null ? "–" : Math.round(v).toString());
const signed = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : "±"}${Math.abs(Math.round(v))}`;
const dayOf = (m: ReadingMeta) => formatDay(m.recordedAt ?? m.savedAt);

function Verdict({ m }: { m: MeasureChange }) {
  const t = useT();
  const lens = useLens();
  const unit = m.unit;
  if (m.verdict === "up" || m.verdict === "down") {
    const Icon = m.verdict === "up" ? ArrowUp : ArrowDown;
    return (
      <p className="cm-verdict" data-called>
        <Icon size={16} aria-hidden />
        {lens === "me" ? t(m.verdict === "up" ? "keep.compare.upMe" : "keep.compare.downMe")
          : t(m.verdict === "up" ? "keep.compare.up" : "keep.compare.down", { d: Math.abs(Math.round(m.diff!)), unit })}
      </p>
    );
  }
  if (m.verdict === "same") {
    return (
      <p className="cm-verdict">
        <Minus size={16} aria-hidden />
        {lens === "clinician" && m.threshold != null && m.diff != null
          ? t("keep.compare.within", { d: signed(m.diff), unit, t: m.key === "hr" ? m.threshold : Math.round(m.threshold) })
          : t("keep.compare.same")}
      </p>
    );
  }
  return (
    <p className="cm-verdict">
      {m.verdict === "missing" ? t("keep.compare.missing") : t("keep.compare.uncallable")}
      {lens === "clinician" && m.verdict === "uncallable" && m.diff != null && <span className="font-mono"> ({signed(m.diff)} {unit})</span>}
    </p>
  );
}

/** The two values on a ruler that starts at zero (the axis runs from -180° to 180°). The striped stretch is how far a
 *  change must reach before it is called. */
function Ruler({ m, max }: { m: MeasureChange; max: number }) {
  const low = m.unit === "°" ? -180 : 0, high = m.unit === "°" ? 180 : max;
  const at = (v: number) => Math.min(100, Math.max(0, (100 * (v - low)) / (high - low)));
  const { a, b, threshold: th } = m;
  return (
    <div className="cm-ruler" aria-hidden>
      {a != null && th != null && <span className="cm-band" style={{ left: `${at(a - th)}%`, width: `${at(a + th) - at(a - th)}%` }} />}
      {a != null && b != null && (
        <span className="cm-move" data-called={m.verdict === "up" || m.verdict === "down" || undefined} style={{ left: `${at(Math.min(a, b))}%`, width: `${Math.abs(at(b) - at(a))}%` }} />
      )}
      {a != null && <i className="cm-a" style={{ left: `${at(a)}%` }} />}
      {b != null && <i className="cm-b" style={{ left: `${at(b)}%` }} />}
    </div>
  );
}

const END: Record<string, string> = { likely: "likely", unlikely: "unlikely", "can't tell": "unsure" };

/** Findings as lines between the two dates: one that came starts in the open, one that went ends there. */
function Moves({ title, hint, items, kind, dates }: {
  title: string; hint?: string; items: CallMove[]; kind: "came" | "went" | "stayed" | "unsure"; dates: [string, string];
}) {
  const t = useT(), lens = useLens();
  if (!items.length) return null;
  const word = (x: Call | null, code: string) => (x === "likely" && callWord({ code, call: x }) === "possible" ? "possible" : x === "likely" ? t("keep.compare.likely") : x === "unlikely" ? t("keep.compare.unlikely") : x === "can't tell" ? t("keep.compare.cantTell") : t("keep.compare.noCall"));
  const list = (
    <ul>
      {items.map((s) => (
        <li key={s.code} data-kind={kind}>
          <p className="cm-found"><span>{s.name}</span>{lens === "clinician" && <em className="font-mono">{s.code}</em>}</p>
          <div className="cm-way">
            <span><span className="sr-only">{dates[0]}: </span>{word(s.from, s.code)}{lens !== "me" && <em className="font-mono"> {pct(s.pa)}</em>}</span>
            <i data-end={END[s.from ?? ""] ?? "none"} aria-hidden /><b aria-hidden /><i data-end={END[s.to ?? ""] ?? "none"} aria-hidden />
            <span><span className="sr-only">{dates[1]}: </span>{word(s.to, s.code)}{lens !== "me" && <em className="font-mono"> {pct(s.pb)}</em>}</span>
          </div>
        </li>
      ))}
    </ul>
  );
  if (kind === "unsure" && items.length > 3) {
    return <details className="cm-group"><summary><span className="cm-sum">{title} <i>{items.length}</i></span><span>{hint}</span></summary>{list}</details>;
  }
  return <div className="cm-group"><h3>{title}</h3>{hint && <p>{hint}</p>}{list}</div>;
}

/** Ten seconds of lead II from each day, one over the other at one scale. */
function Rows({ sides }: { sides: [Side, Side] }) {
  const t = useT();
  const rows = useMemo(() => sides.map((s) => {
    const d = s.analysis.display, col = d.leads.findIndex((l) => l.toLowerCase() === "ii");
    return col >= 0 ? leadPath(d, col, 0, 10, 0, 0) : "";
  }), [sides]);
  return (
    <section aria-labelledby="cmp-t">
      <div className="cm-rows-head"><h2 id="cmp-t" className="display-m">{t("keep.compare.traces")}</h2><p>{t("keep.compare.tracesHint")}</p></div>
      <div className="cm-rows-paper" tabIndex={0} role="region" aria-label={t("keep.compare.traces")}>
        {sides.map((s, i) => (
          <figure key={s.meta.id}>
            <figcaption>{dayOf(s.meta)}{!rows[i] && `: ${t("keep.strip.noTrace").toLowerCase()}`}</figcaption>
            <svg viewBox="0 0 250 1" aria-hidden>{rows[i] && <path d={rows[i]} />}</svg>
          </figure>
        ))}
      </div>
    </section>
  );
}

const To = () => <svg className="cm-to" viewBox="0 0 34 12" aria-hidden><path d="M0 6H32M27 1.5L32 6L27 10.5" /></svg>;

/** Two readings, the earlier one first. `note` sits under the words (two different people, say). */
export function CompareView({ earlier, later, note }: { earlier: Side; later: Side; note?: React.ReactNode }) {
  const t = useT();
  const lens = useLens();
  const when = useWhen();
  const own = useOwnName();
  const status = useStatusText();
  const c = useMemo(() => compareReadings(earlier.analysis, later.analysis), [earlier.analysis, later.analysis]);
  const sides = useMemo<[Side, Side]>(() => [earlier, later], [earlier, later]);
  const rows = c.measures.filter((m) => BY_LENS[lens].includes(m.key));
  const f = c.findings, dates: [string, string] = [dayOf(earlier.meta), dayOf(later.meta)];
  const label = (k: string) => (lens === "clinician" && k === "qtcf" ? "QTc (Fridericia)" : t(`measure.${k as "hr"}.label`));
  const ma = earlier.analysis.diagnosis.model, mb = later.analysis.diagnosis.model;
  const bases = new Set(rows.map((r) => r.basis));
  const most = (unit: string, floor: number, step: number) =>
    Math.max(floor, Math.ceil(Math.max(0, ...rows.filter((r) => r.unit === unit).flatMap((r) => [r.a ?? 0, r.b ?? 0])) / step) * step);
  const maxMs = most("ms", 500, 100), maxBpm = most("bpm", 150, 50);
  const why = f.reason === "notRead" ? t("keep.compare.notRead") : t("keep.compare.uncalled");
  const dated = earlier.meta.recordedAt && later.meta.recordedAt;
  const otherModels = !c.sameModel && ma && mb;

  return (
    <article className="cm">
      <header className="cm-open">
        <div role="status">
          <p className="kick">
            {dated ? t("keep.compare.between", { a: dates[0], b: dates[1], gap: gapText(t, dateKey(later.meta) - dateKey(earlier.meta)) })
              : t("keep.compare.betweenSame", { a: when(earlier.meta), b: when(later.meta) })}
          </p>
          <h1 className="display-l">{c.nothingImportant ? t("keep.compare.nothingTitle") : !f.comparable ? t("keep.compare.partialTitle") : t("keep.compare.changedTitle")}</h1>
          <p className="lede">{c.nothingImportant ? t("keep.compare.nothingBody") : !f.comparable ? why : t("keep.compare.changedBody")}</p>
        </div>
        <ul className="cm-two">
          {[{ s: earlier, k: "keep.compare.earlier" as const }, { s: later, k: "keep.compare.later" as const }].map(({ s, k }) => (
            <li key={s.meta.id}>
              <p>{t(k)}</p>
              <Link href={`/my-heart/r/${s.meta.id}`} title={t("keep.compare.open")}>{own(s.meta)}</Link>
              <p>{when(s.meta)} · {status(s.meta.summary.status)}</p>
            </li>
          ))}
        </ul>
        {(note || otherModels) && (
          <div className="cm-notes">
            {note}
            {otherModels && <p><Info size={17} aria-hidden />{t("keep.compare.differentModels", { a: modelLabel(ma.name), b: modelLabel(mb.name) })}</p>}
          </div>
        )}
      </header>

      <Sheets earlier={earlier.analysis} later={later.analysis} names={dates} />

      <section aria-labelledby="cmp-m">
        <h2 id="cmp-m" className="display-l">{t("keep.compare.measurements")}</h2>
        <ul className="cm-measures">
          {rows.map((m) => (
            <li key={m.key} data-key={m.key} data-verdict={m.verdict}>
              <h3>{label(m.key)}</h3>
              <p className="cm-pair">
                <span className="sr-only">{dates[0]}: </span><s>{r0(m.a)}</s><To /><span className="sr-only">{dates[1]}: </span><b>{r0(m.b)}</b> <i>{m.unit}</i>
              </p>
              <Verdict m={m} />
              <Ruler m={m} max={m.unit === "bpm" ? maxBpm : maxMs} />
            </li>
          ))}
        </ul>
        <div className="cm-how">
          <p>{t("keep.compare.ruler", { n: maxMs })} {t("keep.compare.band")}</p>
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

      <section aria-labelledby="cmp-f">
        <h2 id="cmp-f" className="display-l">{t("keep.compare.findings")}</h2>
        {!f.comparable ? <p className="lede cm-whynot">{why}</p> : (
          <div className="cm-moves">
            <p className="cm-dates" aria-hidden><span>{dates[0]}</span><span>{dates[1]}</span></p>
            {!f.appeared.length && !f.disappeared.length && <p className="lede">{t("keep.compare.noneMoved")}</p>}
            <Moves title={t("keep.compare.appeared")} items={f.appeared} kind="came" dates={dates} />
            <Moves title={t("keep.compare.disappeared")} items={f.disappeared} kind="went" dates={dates} />
            <Moves title={t("keep.compare.stayed")} items={f.stayed} kind="stayed" dates={dates} />
            <Moves title={t("keep.compare.unsureTitle")} hint={t("keep.compare.unsureHint")} items={f.unsure} kind="unsure" dates={dates} />
          </div>
        )}
      </section>

      <Rows sides={sides} />
    </article>
  );
}

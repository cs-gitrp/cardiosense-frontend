"use client";
import { AlertTriangle, Check, ExternalLink, Siren } from "lucide-react";
import {
  anyUrgent, flaggedFields, translatorRows, withStudy,
  type MeasuredVsPrinted, type Overrule, type Printout, type TranslatorRow,
} from "@/lib/cardiosense/photo";
import { pct } from "@/lib/cardiosense/reading";
import { useT } from "@/lib/i18n/useT";
import type { Key } from "@/lib/i18n";
import { useLang, useLens } from "@/lib/prefs/useLens";
import { cn } from "@/lib/utils";

const UNIT: Record<string, string> = { heart_rate_bpm: "bpm", pr_ms: "ms", qrs_ms: "ms", qt_ms: "ms", qtc_ms: "ms", qrs_axis_deg: "°" };
const num = (v: number | null | undefined, unit = "") => (v == null || !Number.isFinite(v) ? "–" : `${Math.round(v)}${unit === "°" ? "°" : unit ? ` ${unit}` : ""}`);

/** The 112 card for a printout that carries an emergency line. */
export function UrgentPrint() {
  const t = useT();
  return (
    <div role="alert" className="flex items-start gap-3 rounded border border-[color:var(--heart-line)] bg-heart-soft px-5 py-4">
      <Siren size={20} className="mt-0.5 shrink-0 text-heart" aria-hidden />
      <div>
        <p className="font-medium text-ink">{t("photo.tr.urgentTitle")}</p>
        <p className="mt-0.5 text-sm text-ink-2">{t("photo.tr.urgentBody")}</p>
      </div>
    </div>
  );
}

function Study({ o }: { o: Overrule }) {
  const t = useT();
  if (!o.url || !/^https:\/\//.test(o.url)) return null;
  return (
    <a href={o.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-ink-3 underline underline-offset-2 hover:text-ink">
      {t("photo.tr.study")} <ExternalLink size={11} aria-hidden />
    </a>
  );
}

function OverruleLine({ o }: { o: Overrule }) {
  const t = useT();
  const lens = useLens();
  return (
    <p className="text-xs text-ink-2">
      <span className="font-medium text-ink">{t("photo.tr.overrule")}: </span>{o.says}
      {" "}<Study o={o} />
      {lens === "clinician" && o.reference && <span className="mt-0.5 block text-xs text-ink-3">{o.reference}</span>}
    </p>
  );
}

function Ours({ r }: { r: TranslatorRow }) {
  const t = useT();
  const o = r.ours;
  return (
    <p className="text-xs text-ink-2">
      <span className="font-medium text-ink">{t("photo.tr.ours")}: </span>
      {!o ? t("photo.tr.oursNone")
        : o.call ? <>{o.name} · {t("photo.tr.oursProb", { call: t(`photo.tr.calls.${o.call}` as Key), p: o.probability != null ? pct(o.probability) : "–" })}</>
        : <>{o.name} · {t("photo.tr.oursProbOnly", { p: o.probability != null ? pct(o.probability) : "–" })}</>}
    </p>
  );
}

function Row({ r, nested = false }: { r: TranslatorRow; nested?: boolean }) {
  const t = useT();
  const hasParts = r.parts.length > 0;
  return (
    <li className={cn(nested ? "ph-part" : "ph-line")}>
      <p className="flex flex-wrap items-center gap-2">
        {!nested && <span className="label-mono">{t("photo.tr.printed")}</span>}
        <span className="break-all font-mono text-sm text-ink" lang="en">{r.text}</span>
        {r.unsure && <span className="chip border-[color:var(--call-unsure-line)] bg-unsure-soft text-unsure">{t("photo.tr.unsure", { word: r.unsure })}</span>}
        {r.urgent && <span className="chip border-[color:var(--heart-line)] bg-heart-soft text-heart">{t("photo.tr.urgentChip")}</span>}
      </p>
      {hasParts ? (
        <ul className="mt-2 space-y-2">{r.parts.map((p, i) => <Row key={i} r={p} nested />)}</ul>
      ) : (
        <div className="mt-1.5 space-y-1">
          <p className={cn("text-sm", r.plain ? "text-ink-2" : "italic text-ink-3")}>{r.plain ?? t("photo.tr.plainMissing")}</p>
          {r.overrule && <OverruleLine o={r.overrule} />}
          {r.matched && <Ours r={r} />}
        </div>
      )}
    </li>
  );
}

/** "What the printout says": the machine's statements in plain words, its header, and its numbers beside ours. */
export function Translator({ p, showUrgent = true }: { p: Printout | null | undefined; showUrgent?: boolean }) {
  const t = useT();
  const lang = useLang();
  if (!p) return null;
  const rows = translatorRows(p, lang), general = withStudy(p.general_overrule);
  return (
    <section className="panel ph-sec" aria-labelledby="tr-h">
      <div className="max-w-2xl">
        <h2 id="tr-h" className="title-sub">{t("photo.tr.title")}</h2>
        <p className="mt-1 text-sm text-ink-2">{t("photo.tr.intro")}</p>
      </div>
      {showUrgent && anyUrgent(rows) && <UrgentPrint />}
      {!p.available || !rows.length ? (
        <div className="cal text-ink-2">
          <p>{t("photo.tr.none")}</p>
          {p.reason && <p className="mt-1 text-xs text-ink-3">{t("photo.tr.noneReason", { msg: p.reason })}</p>}
        </div>
      ) : (
        <>
          {general && (
            <div className="cal">
              <p className="text-sm font-medium text-ink">{t("photo.tr.generalTitle")}</p>
              <p className="mt-0.5 text-sm text-ink-2">{general.says}</p>
              <p className="mt-1 text-xs"><Study o={general} /></p>
            </div>
          )}
          <ul className="space-y-2">{rows.map((r, i) => <Row key={i} r={r} />)}</ul>
        </>
      )}
      <p className="text-xs text-ink-3">{t("photo.tr.handwriting")}</p>
      {p.available && p.header && <Header h={p.header} />}
      {p.available && (p.measured_vs_printed?.length ?? 0) > 0 && <VsTable rows={p.measured_vs_printed!} p={p} />}
    </section>
  );
}

function Header({ h }: { h: NonNullable<Printout["header"]> }) {
  const t = useT();
  const items: [string, string][] = [];
  const f = (k: string) => t(`photo.tr.fields.${k}` as Key);
  if (h.date) items.push([f("date"), h.date.text]);
  if (h.time) items.push([f("time"), h.time]);
  if (h.age_years != null) items.push([f("age"), t("photo.tr.years", { n: Math.round(h.age_years) })]);
  if (h.sex) items.push([f("sex"), h.sex === "m" ? t("photo.tr.male") : t("photo.tr.female")]);
  for (const k of ["heart_rate_bpm", "pr_ms", "qrs_ms", "qt_ms", "qtc_ms"] as const) {
    if (h[k] != null) items.push([f(k), num(h[k], UNIT[k])]);
  }
  const ax = h.axes_deg;
  if (ax && (ax.p != null || ax.qrs != null || ax.t != null)) items.push([f("axes"), [ax.p, ax.qrs, ax.t].map((v) => num(v, "°")).join(" / ")]);
  if (!items.length) return null;
  return (
    <div>
      <h3 className="title-item">{t("photo.tr.header")}</h3>
      <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3 lg:grid-cols-5">
        {items.map(([k, v]) => (
          <div key={k} className="min-w-0">
            <dt className="text-xs text-ink-3">{k}</dt>
            <dd className="break-words font-mono text-sm text-ink">{v}</dd>
            {k === f("date") && h.date?.ambiguous && <dd className="text-xs text-ink-3">{t("photo.tr.dateUnclear")}</dd>}
          </div>
        ))}
      </dl>
    </div>
  );
}

/** "max(5 bpm, 10%)" is how the rule is written; a person reads "5 bpm or 10%". */
const allowed = (s: string | null | undefined) => s?.replace(/^max\((.+), (.+)\)$/, "$1 or $2").replace(/ degrees$/, "°");

function VsTable({ rows, p }: { rows: MeasuredVsPrinted[]; p: Printout }) {
  const t = useT();
  const lens = useLens();
  const flagged = flaggedFields(p);
  const label = (k: string) => {
    const key = `photo.tr.fields.${k}` as Key;
    const s = t(key);
    return s === key ? k : s;
  };
  return (
    <div>
      <h3 className="title-item">{t("photo.tr.vs")}</h3>
      <p className="mt-1 text-xs text-ink-3">{t("photo.tr.vsIntro")}</p>
      <div className="mt-2 overflow-x-auto" tabIndex={0} role="region" aria-label={t("photo.tr.vs")}>
        <table className="w-full min-w-[22rem] text-sm">
          <thead>
            <tr className="border-b border-line text-left text-xs text-ink-3">
              <th scope="col" className="py-1.5 pr-3 font-medium"><span className="sr-only">{t("photo.tr.header")}</span></th>
              <th scope="col" className="py-1.5 pr-3 font-medium">{t("photo.tr.vsPrinted")}</th>
              <th scope="col" className="py-1.5 pr-3 font-medium">{t("photo.tr.vsOurs")}</th>
              {lens !== "me" && <th scope="col" className="py-1.5 pr-3 font-medium">{t("photo.tr.vsDiff")}</th>}
              {lens === "clinician" && <th scope="col" className="py-1.5 pr-3 font-medium">{t("photo.tr.vsAllowed")}</th>}
              <th scope="col" className="py-1.5 font-medium"><span className="sr-only">{t("photo.tr.vsFlag")}</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const u = UNIT[r.field] ?? "";
              return (
                <tr key={r.field} className="border-b border-line last:border-0">
                  <th scope="row" className="py-1.5 pr-3 text-left font-medium text-ink">{label(r.field)}</th>
                  <td className="py-1.5 pr-3 font-mono text-ink-2">{num(r.printed, u)}</td>
                  <td className="py-1.5 pr-3 font-mono text-ink-2">{num(r.ours, u)}</td>
                  {lens !== "me" && <td className="py-1.5 pr-3 font-mono text-ink-2">{r.difference == null ? "–" : `${r.difference > 0 ? "+" : r.difference < 0 ? "−" : ""}${Math.abs(Math.round(r.difference))}`}</td>}
                  {lens === "clinician" && <td className="py-1.5 pr-3 font-mono text-xs text-ink-3">{allowed(r.tolerance)}</td>}
                  <td className="py-1.5">
                    {r.flag ? (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-unsure"><AlertTriangle size={13} aria-hidden /> {t("photo.tr.vsFlag")}</span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs text-ok"><Check size={13} aria-hidden /> {t("photo.tr.vsOk")}</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className={cn("mt-2 text-sm", flagged.length ? "text-ink" : "text-ink-2")}>
        {flagged.length ? t("photo.tr.vsFlagged", { n: flagged.length, total: rows.length }) : t("photo.tr.vsNoneFlagged")}
      </p>
      <p className="mt-1 text-xs text-ink-3">{t("photo.tr.vsRule")}</p>
    </div>
  );
}

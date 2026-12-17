"use client";
/**
 * The textbook reader next to the model: for each finding, whether published criteria are met by the measurements,
 * and whether the two readers agree. Rules that matched PTB-XL's cardiologists poorly in validation (FINDINGS,
 * 17 Dec 2026: long QTc PPV 0.02, ST elevation 0.02, limb low voltage 0.03, RVH 0.08, incomplete RBBB sensitivity
 * 0.07, incomplete LBBB 0) are marked "read with care".
 */
import { BookCheck } from "lucide-react";
import type { Criteria, CriteriaRule, CriteriaStatement, Statement } from "@/lib/cardiosense/types";
import { useT } from "@/lib/i18n/useT";
import { useLens } from "@/lib/prefs/useLens";
import { cn } from "@/lib/utils";

export const WITH_CARE = /^(long_qtc|st_elevation_|low_voltage_|rvh$|incomplete_rbbb$|incomplete_lbbb$)/;

/** "qrs_ms: 132.65" -> "QRS 133 ms"; booleans yes/no; mV to two decimals. */
export function formatValue(key: string, v: number | string | boolean | null, yesNo: [string, string]): string {
  const label = key.replace(/_(ms|mv|mV|deg)$/, "").replace(/_/g, " ").replace(/\bqrs\b/i, "QRS").replace(/\bpr\b/i, "PR")
    .replace(/\bqtc\b/i, "QTc").replace(/\bst\b/i, "ST");
  if (v === null || v === undefined) return `${label}: –`;
  if (typeof v === "boolean") return `${label}: ${v ? yesNo[0] : yesNo[1]}`;
  if (typeof v === "number") {
    if (/_ms$/.test(key)) return `${label} ${Math.round(v)} ms`;
    if (/_mv$/i.test(key)) return `${label} ${v.toFixed(2)} mV`;
    if (/_deg$/.test(key)) return `${label} ${Math.round(v)}°`;
    return `${label} ${Number.isInteger(v) ? v : v.toFixed(2)}`;
  }
  return `${label}: ${v}`;
}

export function statementCriteria(c: Criteria | null | undefined, code: string): { st: CriteriaStatement; rules: CriteriaRule[] } | null {
  const st = c?.statements.find((x) => x.code === code);
  if (!c || !st) return null;
  return { st, rules: c.rules.filter((r) => st.rules.includes(r.rule)) };
}

/** Under one finding: the textbook verdict, told by the lens. */
export function CriteriaNote({ code, criteria }: { code: string; criteria?: Criteria | null }) {
  const t = useT();
  const lens = useLens();
  const sc = statementCriteria(criteria, code);
  if (!sc) return null;
  const { st, rules } = sc;
  const careful = rules.some((r) => r.status === "met" && WITH_CARE.test(r.rule));
  const line = st.agreement === "agree" ? t("criteria.agree")
    : st.agreement === "model_only" ? t("criteria.modelOnly")
      : st.agreement === "rules_only" ? t("criteria.rulesOnly")
        : st.rules_verdict === "not_measurable" ? t("criteria.notMeasurable")
          : st.rules_verdict === "met" ? t("criteria.met") : null;
  if (!line && lens === "me") return null;
  const tone = st.agreement === "agree" ? "text-ok" : st.agreement === "rules_only" || st.agreement === "model_only" ? "text-unsure" : "text-ink-3";
  return (
    <div className="mt-2 rounded-[10px] border border-line bg-surface-2 px-3 py-2 text-[13px]">
      <p className="flex items-start gap-2 text-ink-2">
        <BookCheck size={14} className={cn("mt-0.5 shrink-0", tone)} aria-hidden />
        <span><span className="label-mono mr-1.5">{t("criteria.label")}</span>{line ?? t("criteria.notMet")}</span>
      </p>
      {lens !== "me" && rules.map((r) => (
        <div key={r.rule} className="mt-1.5 pl-6 text-ink-3">
          <p>
            <span className="text-ink-2">{r.name}</span>{" "}
            <span className={cn("font-mono text-[11px]", r.status === "met" ? "text-ink" : "text-ink-3")}>
              {r.status === "met" ? "✓" : r.status === "not_met" ? "✗" : "–"}
            </span>
          </p>
          <p className="font-mono text-[11px]">
            {Object.entries(r.values).slice(0, lens === "clinician" ? 12 : 4).map(([k, v]) => formatValue(k, v, [t("criteria.yes"), t("criteria.no")])).join(" · ")}
          </p>
          {lens === "clinician" && <p className="mt-0.5 text-[11px]"><span className="label-mono mr-1">{t("criteria.source")}</span>{r.source}</p>}
          {r.reason && lens === "clinician" && <p className="mt-0.5 text-[11px]">{r.reason}</p>}
        </div>
      ))}
      {careful && <p className="mt-1.5 pl-6 text-[12px] text-unsure">{t("criteria.care")}</p>}
    </div>
  );
}

/** Where the model and the textbook disagree, as two short lists. */
export function TwoReaders({ criteria, statements }: { criteria?: Criteria | null; statements: Statement[] }) {
  const t = useT();
  if (!criteria?.statements.length) return null;
  const name = new Map(statements.map((s) => [s.code, s.name]));
  const modelOnly = criteria.statements.filter((s) => s.agreement === "model_only");
  const rulesOnly = criteria.statements.filter((s) => s.agreement === "rules_only");
  // secondary ST-T change: with a complete bundle branch block, ST/T findings disagreeing is expected (AHA 2009 Part III)
  const block = criteria.rules.some((r) => (r.rule === "complete_rbbb" || r.rule === "complete_lbbb") && r.status === "met");
  const stt = /^(ISC|INJ|STD_|STE_|NST_|NT_|NDT|TAB_|INVT|LOWT)/;
  const secondary = block && [...modelOnly, ...rulesOnly].some((s) => stt.test(s.code));
  const list = (xs: CriteriaStatement[]) => (
    <ul className="mt-1 space-y-0.5 text-ink">{xs.map((s) => <li key={s.code}>{name.get(s.code) ?? s.code}</li>)}</ul>
  );
  return (
    <section className="panel p-5 text-sm" aria-labelledby="readers-h">
      <h3 id="readers-h" className="font-display text-[15px] font-semibold text-ink">{t("criteria.readersTitle")}</h3>
      <p className="mt-1 text-ink-2">{t("criteria.readersIntro")}</p>
      {!modelOnly.length && !rulesOnly.length ? (
        <p className="mt-3 text-ink-2">{t("criteria.readersAgree")}</p>
      ) : (
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          {modelOnly.length > 0 && <div><p className="label-mono">{t("criteria.modelOnlyList")}</p>{list(modelOnly)}</div>}
          {rulesOnly.length > 0 && <div><p className="label-mono">{t("criteria.rulesOnlyList")}</p>{list(rulesOnly)}</div>}
        </div>
      )}
      {secondary && <p className="mt-3 border-t border-line pt-3 text-ink-2">{t("criteria.secondary")}</p>}
    </section>
  );
}

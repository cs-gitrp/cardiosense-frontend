"use client";
/** Every finding on one line, from a coin toss to perfect, and the same numbers as a table. */
import { useMemo, useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import type { ModelInfo, StatementEvidence } from "@/lib/cardiosense/types";
import { auc, modelLabel, pct } from "@/lib/cardiosense/reading";
import { slugFor } from "@/lib/cardiosense/findings/slug";
import { Segmented } from "@/components/ui/Segmented";
import { useT } from "@/lib/i18n/useT";
import { useLens } from "@/lib/prefs/useLens";
import { MoreRows, useMore } from "./MoreRows";
import { Whisker } from "./Whisker";
import { facts } from "@/components/ui/facts";

const LO = 0.4, HI = 1, few = (s: StatementEvidence) => (s.test?.positives ?? 0) < 10;
type SortKey = "name" | "auc" | "positives";

/** Dots that never cover each other: each takes the lowest free place above its score. */
export function swarm(xs: number[], gap: number): number[] {
  const rows: number[] = [], out = xs.map(() => 0);
  xs.map((x, i) => [x, i] as const).sort((a, b) => a[0] - b[0]).forEach(([x, i]) => { let r = 0; while (rows[r] != null && x - rows[r] < gap) r++; rows[r] = x; out[i] = r; });
  return out;
}

export function Ladder({ m }: { m: ModelInfo }) {
  const t = useT(), lens = useLens();
  const [q, setQ] = useState(""), [sort, setSort] = useState<SortKey>("auc"), [on, setOn] = useState<string | null>(null);
  const all = useMemo(() => m.statements.filter((s) => s.test?.auc != null), [m]);
  const x = (v: number) => ((v - LO) / (HI - LO)) * 100, wide = useMemo(() => swarm(all.map((s) => x(s.test!.auc!)), 1.45), [all]), slim = useMemo(() => swarm(all.map((s) => x(s.test!.auc!)), 4), [all]);
  const needle = q.trim().toLowerCase(), hit = (s: StatementEvidence) => !needle || s.name.toLowerCase().includes(needle) || s.code.toLowerCase().includes(needle);
  const rows = useMemo(() => {
    const r = m.statements.filter(hit), key = (s: StatementEvidence) => (sort === "auc" ? -(s.test?.auc ?? -1) : -(s.test?.positives ?? 0));
    if (sort === "name") return r.sort((a, b) => a.name.localeCompare(b.name));
    // a perfect AUC from one or two positive test ECGs says little: those rank after the statements with real evidence
    return r.sort((a, b) => (sort === "auc" ? Number(few(a)) - Number(few(b)) : 0) || key(a) - key(b));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [m, needle, sort]);
  const more = useMore(rows, 10), n = m.statements.find((s) => s.test)?.test?.n;
  const shown = all.find((s) => s.code === on) ?? null;
  return (
    <section className="ev-sec" aria-labelledby="stmt-h" id="findings">
      <div className="ev-head">
        <h2 id="stmt-h" className="display-m">{all.length} findings, from a coin toss to perfect</h2>
        <p className="lede">{t(lens === "clinician" ? "hood.ev.table.lead" : "hood.ev.table.leadMe", { dataset: m.test.dataset?.split(",")[0] ?? "", n: n ? n.toLocaleString("en-US") : "–", rule: m.threshold_rule ?? t("hood.ev.table.ruleDefault") })}</p>
      </div>
      <figure className="ev-swarm" aria-hidden onPointerLeave={() => setOn(null)}>
        <figcaption>{shown
          ? <><b>{shown.name}</b> <span className="n">{auc(shown.test!.auc)}</span> <small>{shown.test!.auc_ci95 && `95% CI ${auc(shown.test!.auc_ci95[0])}–${auc(shown.test!.auc_ci95[1])}, `}{shown.test!.positives} test examples</small></>
          : <small>{modelLabel(m.name)}. Each dot is a finding; hollow ones have fewer than 10 test examples. Pick one, or search below.</small>}</figcaption>
        <div className="ev-line">
          {all.map((s, i) => (
            <button key={s.code} type="button" tabIndex={-1} data-few={few(s) || undefined} data-dim={(needle && !hit(s)) || undefined} data-on={on === s.code || undefined}
              style={{ left: `${x(s.test!.auc!)}%`, ["--r" as string]: wide[i], ["--rs" as string]: slim[i] }} onPointerEnter={() => setOn(s.code)} onClick={() => setOn(s.code)} />
          ))}
          {shown?.test?.auc_ci95 && <i style={{ left: `${Math.max(0, x(shown.test.auc_ci95[0]))}%`, width: `${x(shown.test.auc_ci95[1]) - Math.max(0, x(shown.test.auc_ci95[0]))}%` }} />}
          {[0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1].map((v) => <span key={v} className="ev-tick" style={{ left: `${x(v)}%` }}>{v === 0.5 ? "0.5 coin toss" : v === 1 ? "1 perfect" : v}</span>)}
        </div>
      </figure>
      <div className="ev-tools">
        <label className="ev-search">
          <span className="sr-only">{t("hood.ev.table.find")}</span><Search size={16} aria-hidden />
          <input className="field" placeholder={t("hood.ev.table.find")} value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <Segmented label={t("hood.ev.table.sort")} value={sort} onChange={setSort} options={[
          { value: "auc", label: t("hood.ev.table.sortAuc") }, { value: "positives", label: t("hood.ev.table.sortPos") }, { value: "name", label: t("hood.ev.table.sortName") },
        ]} />
      </div>
      <div ref={facts} data-stack="tight" className="tbl" tabIndex={0} role="region" aria-label={t("hood.ev.table.title", { model: modelLabel(m.name) })}>
        <table style={{ minWidth: 820 }}>
          <thead><tr>
            <th scope="col">{t("hood.ev.table.statement")}</th><th scope="col">{t("hood.ev.table.auc")}</th><th scope="col">{t("hood.ev.table.examples")}</th>
            <th scope="col">{t("hood.ev.table.sens")}</th><th scope="col">{t("hood.ev.table.spec")}</th><th scope="col">{t("hood.ev.table.ppv")}</th><th scope="col"><span className="sr-only">{t("hood.ev.table.misreads")}</span></th>
          </tr></thead>
          <tbody>
            {more.rows.map((s) => {
              const r = s.test, ci = r?.auc_ci95;
              return (
                <tr key={s.code}>
                  <th scope="row">{s.name}<small className="n">{s.code}</small></th>
                  <td className="n"><span className="ev-cell"><b>{auc(r?.auc)}</b><Whisker v={r?.auc} lo={ci?.[0]} hi={ci?.[1]} min={0.5} max={1} hollow={few(s)} /></span>{ci && <small>{auc(ci[0])}–{auc(ci[1])}</small>}</td>
                  <td className="n" data-few={few(s) || undefined}>{r ? r.positives : "–"}{few(s) && r && <small>{t("hood.common.tooFew")}</small>}</td>
                  {s.threshold == null ? <td colSpan={3}><small>{t("hood.ev.table.noCut")}</small></td>
                    : <><td className="n">{pct(r?.sensitivity)}</td><td className="n">{pct(r?.specificity)}</td><td className="n">{pct(r?.ppv)}</td></>}
                  <td><Link className="ev-go" href={`/evidence/${slugFor(s.code)}`} aria-label={`${t("hood.ev.table.misreads")}: ${s.name}`}>{t("hood.ev.table.misreads")}</Link></td>
                </tr>
              );
            })}
            {rows.length === 0 && <tr><td colSpan={7}>{t("hood.ev.table.noMatch", { q })}</td></tr>}
          </tbody>
        </table>
      </div>
      <MoreRows more={more} what="findings" />
      <p className="ev-foot">{t("hood.ev.table.foot")}</p>
    </section>
  );
}

"use client";
/** The five models take turns. Set what a recording is like and follow the line to the one that reads it; its own test
 *  results stand beside it. */
import { useState } from "react";
import type { ModelInfo } from "@/lib/cardiosense/types";
import { SCENARIO_COPY, auc, modelLabel } from "@/lib/cardiosense/reading";
import { useT } from "@/lib/i18n/useT";
import type { Key } from "@/lib/i18n";
import { useLens } from "@/lib/prefs/useLens";
import { cn } from "@/lib/utils";
import { kindOf, roleText } from "./roles";
import { Whisker } from "./Whisker";

type Case = { leads: boolean; long: boolean; wander: boolean };

/** Which model reads a recording like this (the server's own order: missing leads, then length, then wander). */
export function readerFor(models: ModelInfo[], c: Case): ModelInfo | undefined {
  if (!c.leads) return models.find((m) => m.input.accepts_missing);
  const base = models.find((m) => !m.route && !m.input.accepts_missing && (c.long ? m.role === "primary" : m.role !== "primary"));
  return (c.wander && models.find((m) => m.route?.replaces === base?.name)) || base;
}

const caseOf = (m: ModelInfo, models: ModelInfo[]): Case => {
  const base = m.route ? models.find((x) => x.name === m.route!.replaces) ?? m : m;
  return { leads: !m.input.accepts_missing, long: base.role === "primary", wander: !!m.route };
};

export function Readers({ models, selected, onSelect }: { models: ModelInfo[]; selected: ModelInfo; onSelect: (name: string) => void }) {
  const t = useT(), lens = useLens();
  const [c, setC] = useState<Case>(() => caseOf(selected, models));
  const set = (next: Partial<Case>) => { const v = { ...c, ...next }; setC(v); const m = readerFor(models, v); if (m) onSelect(m.name); };
  const pick = (m: ModelInfo) => { setC(caseOf(m, models)); onSelect(m.name); };
  const m = selected, test = m.test, ci = test.macro_auc_ci95;
  const singles = Object.entries(test.single_model_macro_auc ?? {}), scenarios = Object.entries(test.by_scenario ?? {});
  const mv = models.find((x) => x.route)?.route?.above;
  return (
    <section className="ev-sec" aria-labelledby="readers-h">
      <div className="ev-head">
        <h2 id="readers-h" className="display-m">Five readers take turns</h2>
        <p className="lede">No single model suits every recording. Say what yours is like and see who reads it.</p>
      </div>
      <div className="ev-relay">
        <fieldset className="ev-switches">
          <legend className="label-mono">The recording has</legend>
          <Switch on={c.leads} label="All 12 leads" off="Leads missing, like a watch or a cropped printout" onChange={(v) => set({ leads: v })} />
          <Switch on={c.long} label="10 seconds or more" off="A shorter strip" onChange={(v) => set({ long: v })} disabled={!c.leads} />
          <Switch on={!c.wander} label="A steady baseline" off={mv ? `A baseline that drifts more than ${mv.toFixed(2)} mV` : "A drifting baseline"} onChange={(v) => set({ wander: !v })} disabled={!c.leads} />
        </fieldset>
        <ul className="ev-readers" aria-label="The five models">
          {models.map((x) => (
            <li key={x.name}>
              <button type="button" aria-pressed={x.name === m.name} onClick={() => pick(x)}>
                <span>{modelLabel(x.name)}</span><b>{auc(x.test.macro_auc)}</b>
              </button>
            </li>
          ))}
        </ul>
        <article className="slip ev-sheet" key={m.name} aria-live="polite">
          <p className="kick">{t(`hood.ev.models.kind.${kindOf(m)}`)}</p>
          <h3 className="title-sub">{modelLabel(m.name)}</h3>
          <p className="ev-role">{roleText(m, t)}</p>
          <p className="ev-score"><span className="figure">{auc(test.macro_auc)}</span><span>{t("hood.ev.models.macro")}{ci && <small>{t("hood.common.ci", { lo: auc(ci.low), hi: auc(ci.high) })}</small>}</span></p>
          {ci && <Whisker v={test.macro_auc} lo={ci.low} hi={ci.high} min={0.85} max={1} ends />}
          {lens !== "me" && (
            <dl className="ev-facts">
              {test.ece != null && <div><dt>{t("hood.ev.models.ece")}</dt><dd>{test.ece.toFixed(3)}</dd></div>}
              {singles.length > 1 && singles.map(([k, v]) => <div key={k}><dt>{t("hood.ev.models.alone", { name: k })}</dt><dd>{auc(v)}</dd></div>)}
              {test.combination_gain && <div><dt>{t("hood.ev.models.gain")} <small>{t("hood.ev.models.gainCi", { lo: test.combination_gain.ci95[0].toFixed(3), hi: test.combination_gain.ci95[1].toFixed(3) })}</small></dt><dd>+{test.combination_gain.macro_auc_gain.toFixed(3)}</dd></div>}
              {scenarios.map(([k, v]) => <div key={k}><dt>{t("hood.ev.models.from", { scenario: k in SCENARIO_COPY ? t(`hood.ev.models.scenario.${k}` as Key) : k })}</dt><dd>{auc(v.macro_auc)}</dd></div>)}
            </dl>
          )}
          {m.route?.evidence && <p className={cn("cal", "ev-why")}>{t("hood.ev.models.wander", { mv: 2, routed: auc(m.route.evidence.auc_routed), served: auc(m.route.evidence.auc_served) })}</p>}
        </article>
      </div>
      <p className="ev-foot">Macro AUC: pick one ECG with a finding and one without, and it is how often the model ranks the right one higher, averaged over the findings. 1 is always, 0.5 is a coin toss.</p>
    </section>
  );
}

function Switch({ on, label, off, onChange, disabled }: { on: boolean; label: string; off: string; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={on} disabled={disabled} className="ev-switch" onClick={() => onChange(!on)}>
      <i aria-hidden /><span><b>{label}</b><small>{on ? "Yes" : off}</small></span>
    </button>
  );
}

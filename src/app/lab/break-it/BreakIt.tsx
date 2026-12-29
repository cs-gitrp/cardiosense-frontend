"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";
import "@/components/reading/reading.css";
import "./breakit.css";
import { EcgViewer } from "@/components/ecg";
import { WhyPanel } from "@/components/reading/WhyPanel";
import { StatusHeader } from "@/components/reading/Panels";
import { ErrorState } from "@/components/system/States";
import { Segmented } from "@/components/ui/Segmented";
import { getSamples, perturbDemo, type Damage } from "@/lib/cardiosense/client";
import { explain, problemMarks } from "@/lib/cardiosense/explain";
import { modelLabel } from "@/lib/cardiosense/reading";
import { callWord, splitLikely } from "@/lib/cardiosense/words";
import type { Analysis, Sample } from "@/lib/cardiosense/types";
import { useT } from "@/lib/i18n/useT";
import { usePrefsOptional } from "@/lib/prefs/PrefsProvider";

const LEADS = ["I", "II", "III", "aVR", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6"];
type LeadState = "on" | "flat" | "missing";
const NEXT: Record<LeadState, LeadState> = { on: "flat", flat: "missing", missing: "on" };
const SLIDERS = [
  { key: "white_noise_mV", label: "breakit.noise", max: 1, step: 0.05 },
  { key: "mains_50hz_mV", label: "breakit.mains", max: 1, step: 0.05 },
  { key: "emg_burst_mV", label: "breakit.muscle", max: 1, step: 0.05 },
  { key: "wander_mV", label: "breakit.wander", max: 4, step: 0.1 },
] as const;

type Levels = Record<(typeof SLIDERS)[number]["key"], number>;
const ZERO: Levels = { white_noise_mV: 0, mains_50hz_mV: 0, emg_burst_mV: 0, wander_mV: 0 };

/** Build the request from the controls; only damage that is actually set is sent. */
export function damageOf(levels: Levels, leads: Record<string, LeadState>, swap: string): Damage {
  const d: Damage = {};
  for (const s of SLIDERS) if (levels[s.key] > 0) d[s.key] = Number(levels[s.key].toFixed(2));
  const off = LEADS.filter((l) => leads[l] === "flat");
  const missing = LEADS.filter((l) => leads[l] === "missing");
  if (off.length) d.leads_off = off;
  if (missing.length) d.leads_missing = missing;
  if (swap !== "none") d.swap = swap as Damage["swap"];
  return d;
}

/** Findings whose call changed from the undamaged reading, most probable first. */
export function changedCalls(clean: Analysis, now: Analysis) {
  const before = new Map(clean.diagnosis.statements.map((s) => [s.code, s.call]));
  return now.diagnosis.statements
    .filter((s) => before.get(s.code) !== s.call)
    .map((s) => ({ code: s.code, name: s.name, from: before.get(s.code) ?? null, to: s.call }))
    .sort((a, b) => (a.to === "likely" ? -1 : 0) - (b.to === "likely" ? -1 : 0));
}

export default function BreakIt() {
  const t = useT();
  const dark = usePrefsOptional()?.resolvedTheme === "dark";
  const [samples, setSamples] = useState<Sample[] | null>(null);
  const [sample, setSample] = useState("ptbxl00057_norm");
  const [levels, setLevels] = useState<Levels>(ZERO);
  const [leads, setLeads] = useState<Record<string, LeadState>>({});
  const [swap, setSwap] = useState("none");
  const [clean, setClean] = useState<Analysis | null>(null);
  const [now, setNow] = useState<Analysis | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [tick, setTick] = useState(0);
  const [all, setAll] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const run = useRef<AbortController | null>(null);

  const damage = useMemo(() => damageOf(levels, leads, swap), [levels, leads, swap]);
  const key = JSON.stringify(damage);

  useEffect(() => { getSamples().then(setSamples).catch(() => setSamples([])); }, []);

  // the undamaged reading of the chosen ECG, once per ECG
  useEffect(() => {
    setClean(null);
    perturbDemo(sample, {}).then(setClean).catch(setError);
  }, [sample, tick]);

  // the damaged reading, a moment after the controls stop moving (the server allows 30 readings a minute)
  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    if (key === "{}") { setNow(null); return; }
    timer.current = setTimeout(async () => {
      run.current?.abort();
      run.current = new AbortController();
      setBusy(true);
      setError(null);
      try {
        setNow(await perturbDemo(sample, damage, 0, { signal: run.current.signal }));
      } catch (e) {
        if (!run.current.signal.aborted) setError(e);
      } finally {
        setBusy(false);
      }
    }, 800);
    return () => { if (timer.current) clearTimeout(timer.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, sample, tick]);

  const shown = now ?? clean;
  const problems = shown ? explain(shown) : [];
  const marks = shown ? problemMarks(shown, problems) : [];
  const changes = clean && now ? changedCalls(clean, now) : [];
  const likely = shown?.diagnosis.statements.filter((s) => s.call === "likely") ?? [];
  const reset = () => { setLevels(ZERO); setLeads({}); setSwap("none"); };

  const held = clean?.diagnosis.statements.filter((x) => x.call === "likely") ?? [];
  const callNow = new Map(shown?.diagnosis.statements.map((x) => [x.code, x.call]));
  const order = useMemo(() => clean?.diagnosis.statements.map((x) => x.code) ?? [], [clean]);
  const fresh = now ? likely.filter((x) => !held.some((h) => h.code === x.code)) : [];
  const tone = shown?.diagnosis.status ?? "ok";

  return (
    <div className="bk">
      <header className="bk-head">
        <h1 className="display-xl">{t("breakit.title")}</h1>
        <p className="lede">{t("breakit.intro")}</p>
      </header>

      <div className="bk-which" role="group" aria-label={t("breakit.demo")}>
        {(samples ?? []).map((x) => (
          <button key={x.name} type="button" aria-pressed={x.name === sample} onClick={() => { setSample(x.name); setNow(null); }}>{x.description.charAt(0).toUpperCase() + x.description.slice(1)}</button>
        ))}
      </div>

      <div className="bk-bench">
        <section className="bk-tools" aria-label={t("breakit.title")}>
          {SLIDERS.map((x) => (
            <label key={x.key} className="bk-slider">
              <span>{t(x.label)} <em>{levels[x.key].toFixed(2)} mV</em></span>
              <Harm kind={x.key} level={levels[x.key] / x.max} />
              <input type="range" className="slider" style={{ ["--at" as string]: `${(levels[x.key] / x.max) * 100}%` }} min={0} max={x.max} step={x.step} value={levels[x.key]} onChange={(e) => setLevels((l) => ({ ...l, [x.key]: Number(e.target.value) }))} />
            </label>
          ))}
          <div className="bk-part">
            <p className="bk-h">{t("breakit.leads")}</p>
            <p className="bk-hint">{t("breakit.leadsHint")}</p>
            <div className="bk-leads">
              {LEADS.map((l) => {
                const st = leads[l] ?? "on";
                return (
                  <button key={l} type="button" onClick={() => setLeads((x) => ({ ...x, [l]: NEXT[st] }))} aria-label={`${l}: ${st}`} data-st={st}>
                    {l}
                    <svg viewBox="0 0 60 16" aria-hidden><path d={st === "on" ? "M2 10H18L21 7L24 10H27L30 2L33 14L35 10H42C45 10 46 6 49 6S53 10 56 10H58" : "M2 10H58"} /></svg>
                  </button>
                );
              })}
            </div>
          </div>
          <div className="bk-part">
            <p className="bk-h">{t("breakit.swap")}</p>
            <Segmented label={t("breakit.swap")} value={swap} onChange={setSwap} size="sm"
              options={[{ value: "none", label: t("breakit.swapNone") }, { value: "LA-RA", label: "LA ↔ RA" }, { value: "RA-LL", label: "RA ↔ LL" }]} />
          </div>
          <div className="bk-undo">
            <button type="button" className="btn-secondary" onClick={reset} disabled={key === "{}"}><RotateCcw size={14} aria-hidden /> {t("breakit.reset")}</button>
            <p className="bk-hint">{t("breakit.limit")}</p>
          </div>
          {/* on a phone the answer rides along under the controls; the full one is read out from its own section */}
          {shown && (
            <a href="#did" className="bk-mini" tabIndex={-1} aria-hidden>
              <b>{busy ? t("breakit.reading") : HEAD[tone] ?? HEAD.ok}</b>
              <Calls a={shown} order={order} />
            </a>
          )}
        </section>

        <section id="did" className="bk-did" aria-live="polite" aria-busy={busy} data-tone={tone}>
          <h2 className="bk-h">{t("breakit.result")}</h2>
          {error ? <ErrorState error={error} onRetry={() => setTick((n) => n + 1)} /> : null}
          {!shown && !error && <p className="display-l bk-wait">{t("breakit.reading")}</p>}
          {shown && (
            <>
              <p className="display-l" data-busy={busy ? "" : undefined}>{busy ? t("breakit.reading") : HEAD[tone] ?? HEAD.ok}</p>
              <Calls a={shown} order={order} />
              <div className="bk-held">
                <p className="bk-h">{t("breakit.likely")}</p>
                <ul>
                  {held.map((x) => {
                    const c = callNow.get(x.code), kept = c === "likely";
                    return <li key={x.code} data-gone={kept ? undefined : ""}><b>{x.name}</b>{!kept ? <span>{c ?? "not read"}</span> : callWord(x) === "possible" && <span className="bk-soft">only possible: often a false alarm</span>}</li>;
                  })}
                  {fresh.map((x) => <li key={x.code} data-fresh=""><b>{x.name}</b><span>{callWord(x) === "possible" ? "possible, and new: likely a false alarm from the damage" : "new, from the damage"}</span></li>)}
                  {!held.length && !fresh.length && <li><b>&ndash;</b></li>}
                </ul>
              </div>
              <StatusHeader d={shown.diagnosis} />
              <dl className="bk-facts">
                <div><dt>{t("breakit.quality")}</dt><dd>{["good", "usable", "unreadable"].includes(shown.quality.verdict) ? t(`quality.${shown.quality.verdict}` as "quality.good") : shown.quality.verdict}</dd></div>
                <div><dt>{t("breakit.model")}</dt><dd>{shown.diagnosis.model ? modelLabel(shown.diagnosis.model.name) : "–"}{shown.diagnosis.routing && <span>{t("breakit.routed")}</span>}</dd></div>
              </dl>
              {now && clean && now.diagnosis.statements.length > 0 && (
                <div className="bk-changed">
                  <p className="bk-h">{t("breakit.changed")}</p>
                  {changes.length ? (
                    <>
                      <ul>
                        {(all ? changes : changes.slice(0, 8)).map((c) => (
                          <li key={c.code}><span>{c.name}</span><span>{t("breakit.from", { from: c.from ?? "–", to: c.to ?? "–" })}</span></li>
                        ))}
                      </ul>
                      {changes.length > 8 && <button type="button" className="pen-link" onClick={() => setAll((v) => !v)}>{all ? "Show fewer" : `Show all ${changes.length}`}</button>}
                    </>
                  ) : <p>{t("breakit.noChange")}</p>}
                </div>
              )}
              <WhyPanel a={shown} problems={problems} />
            </>
          )}
        </section>
      </div>

      {shown && (
        <div className="bk-paper bleed">
          <EcgViewer data={shown.display} title={now ? t("breakit.title") : t("breakit.clean")} theme={dark ? "dark" : "light"}
            attributions={marks.length ? marks : null} attributionLabel={marks.length ? t("why.titleCaution") : undefined} />
        </div>
      )}
    </div>
  );
}

const HEAD: Record<string, string> = { ok: "Still reading.", caution: "Reading, but wary.", refused: "It stopped reading.", unavailable: "No model answered." };

/** The damage drawn on its own slider: what each kind looks like, growing as you add it. A picture of the kind of
 *  noise, not the noise the server adds. */
function Harm({ kind, level }: { kind: keyof Levels; level: number }) {
  const d = useMemo(() => {
    let out = "", r = 7;
    for (let x = 0; x <= 400; x += 2) {
      r = (r * 16807) % 2147483647;
      const n = r / 2147483647 - 0.5, u = x / 400;
      const y = kind === "white_noise_mV" ? n * 2 : kind === "mains_50hz_mV" ? Math.sin(x * 0.42) : kind === "wander_mV" ? Math.sin(u * 11) * 0.8 + Math.sin(u * 4.3) * 0.3 : n * 2.4 * Math.exp(-(((u % 0.34) - 0.17) ** 2) / 0.0035);
      out += `${x ? "L" : "M"}${x} ${(20 - y * 17 * level).toFixed(1)}`;
    }
    return out;
  }, [kind, level]);
  return <svg viewBox="0 0 400 40" preserveAspectRatio="none" aria-hidden><path d={d} vectorEffect="non-scaling-stroke" data-on={level > 0 ? "" : undefined} /></svg>;
}

/** All 71 calls at a glance, always in the same order: tall for likely, half for can't tell, low for unlikely. */
function Calls({ a, order }: { a: Analysis; order: string[] }) {
  const call = new Map(a.diagnosis.statements.map((x) => [x.code, callWord(x)])), weak = splitLikely(a.diagnosis.statements).possible.length, st = a.diagnosis.statements, n = (c: string) => st.filter((x) => x.call === c).length;
  return (
    <figure className="bk-calls">
      <div aria-hidden>{order.map((code, i) => <i key={code} data-call={call.get(code) ?? "none"} style={{ transitionDelay: `${i * 6}ms` }} />)}</div>
      <figcaption>{st.length ? `${n("likely") - weak} likely, ${weak ? `${weak} possible, ` : ""}${n("can't tell")} can’t tell, ${n("unlikely")} unlikely` : "No findings given, so nothing here can mislead."}</figcaption>
    </figure>
  );
}

"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";
import { EcgViewer } from "@/components/ecg";
import { WhyPanel } from "@/components/reading/WhyPanel";
import { StatusHeader } from "@/components/reading/Panels";
import { ErrorState } from "@/components/system/States";
import { PulseLine } from "@/components/brand/PulseLine";
import { Segmented } from "@/components/ui/Segmented";
import { getSamples, perturbDemo, type Damage } from "@/lib/cardiosense/client";
import { explain, problemMarks } from "@/lib/cardiosense/explain";
import { modelLabel } from "@/lib/cardiosense/reading";
import type { Analysis, Sample } from "@/lib/cardiosense/types";
import { useT } from "@/lib/i18n/useT";
import { usePrefsOptional } from "@/lib/prefs/PrefsProvider";
import { cn } from "@/lib/utils";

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

  return (
    <div className="space-y-8">
      <header className="max-w-3xl">
        <h1 className="display-l text-ink">{t("breakit.title")}</h1>
        <p className="mt-3 text-ink-2">{t("breakit.intro")}</p>
      </header>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <section className="panel space-y-5 p-5" aria-label={t("breakit.title")}>
          <div>
            <p className="label-mono mb-2">{t("breakit.demo")}</p>
            <div className="flex flex-wrap gap-1.5">
              {(samples ?? []).map((s) => (
                <button key={s.name} type="button" aria-pressed={s.name === sample} onClick={() => { setSample(s.name); setNow(null); }}
                  className={cn("chip", s.name === sample && "border-heart bg-heart-soft text-ink")}>{s.description}</button>
              ))}
            </div>
          </div>
          {SLIDERS.map((s) => (
            <label key={s.key} className="block">
              <span className="flex items-baseline justify-between text-sm text-ink-2">
                {t(s.label)} <span className="font-mono text-ink">{levels[s.key].toFixed(2)} mV</span>
              </span>
              <input type="range" className="mt-1 w-full accent-[var(--heart)]" min={0} max={s.max} step={s.step} value={levels[s.key]}
                onChange={(e) => setLevels((l) => ({ ...l, [s.key]: Number(e.target.value) }))} />
            </label>
          ))}
          <div>
            <p className="label-mono mb-1">{t("breakit.leads")}</p>
            <p className="mb-2 text-xs text-ink-3">{t("breakit.leadsHint")}</p>
            <div className="grid grid-cols-6 gap-1.5">
              {LEADS.map((l) => {
                const st = leads[l] ?? "on";
                return (
                  <button key={l} type="button" onClick={() => setLeads((x) => ({ ...x, [l]: NEXT[st] }))}
                    aria-label={`${l}: ${st}`}
                    className={cn("rounded-[8px] border px-2 py-1.5 font-mono text-xs",
                      st === "on" && "border-line-strong bg-surface text-ink",
                      st === "flat" && "border-[color:var(--call-unsure-line)] bg-unsure-soft text-unsure",
                      st === "missing" && "border-dashed border-line-strong bg-surface-2 text-ink-3 line-through")}>{l}</button>
                );
              })}
            </div>
          </div>
          <div>
            <p className="label-mono mb-2">{t("breakit.swap")}</p>
            <Segmented label={t("breakit.swap")} value={swap} onChange={setSwap} size="sm"
              options={[{ value: "none", label: t("breakit.swapNone") }, { value: "LA-RA", label: "LA ↔ RA" }, { value: "RA-LL", label: "RA ↔ LL" }]} />
          </div>
          <div className="flex items-center justify-between border-t border-line pt-4">
            <p className="max-w-xs text-xs text-ink-3">{t("breakit.limit")}</p>
            <button type="button" className="btn-secondary" onClick={reset} disabled={key === "{}"}>
              <RotateCcw size={14} aria-hidden /> {t("breakit.reset")}
            </button>
          </div>
        </section>

        <section className="space-y-4" aria-live="polite" aria-busy={busy}>
          <h2 className="font-display text-lg font-semibold text-ink">{t("breakit.result")}</h2>
          {error ? <ErrorState error={error} onRetry={() => setTick((n) => n + 1)} /> : null}
          {busy && <div className="panel px-5 py-4"><p className="text-sm text-ink-2">{t("breakit.reading")}</p><PulseLine mode="loop" beats={4} className="mt-2 h-6 w-full" /></div>}
          {shown && (
            <>
              <StatusHeader d={shown.diagnosis} />
              <div className="panel grid gap-3 p-5 text-sm sm:grid-cols-2">
                <p><span className="label-mono mr-2">{t("breakit.quality")}</span><span className="text-ink">{["good", "usable", "unreadable"].includes(shown.quality.verdict) ? t(`quality.${shown.quality.verdict}` as "quality.good") : shown.quality.verdict}</span></p>
                <p><span className="label-mono mr-2">{t("breakit.model")}</span><span className="text-ink">{shown.diagnosis.model ? modelLabel(shown.diagnosis.model.name) : "–"}</span>
                  {shown.diagnosis.routing && <span className="block text-xs text-ink-3">{t("breakit.routed")}</span>}</p>
                <div className="sm:col-span-2">
                  <p className="label-mono mb-1">{t("breakit.likely")}</p>
                  <p className="text-ink">{likely.length ? likely.map((s) => s.name).join(", ") : "–"}</p>
                </div>
                {now && clean && (
                  <div className="sm:col-span-2">
                    <p className="label-mono mb-1">{t("breakit.changed")}</p>
                    {changes.length ? (
                      <ul className="space-y-0.5">
                        {changes.slice(0, 8).map((c) => (
                          <li key={c.code} className="flex justify-between gap-3">
                            <span className="text-ink">{c.name}</span>
                            <span className="shrink-0 font-mono text-xs text-ink-3">{t("breakit.from", { from: c.from ?? "–", to: c.to ?? "–" })}</span>
                          </li>
                        ))}
                      </ul>
                    ) : <p className="text-ink-2">{t("breakit.noChange")}</p>}
                  </div>
                )}
              </div>
              <WhyPanel a={shown} problems={problems} />
            </>
          )}
        </section>
      </div>

      {shown && (
        <EcgViewer data={shown.display} title={now ? t("breakit.title") : t("breakit.clean")} theme={dark ? "dark" : "light"}
          attributions={marks.length ? marks : null} attributionLabel={marks.length ? t("why.titleCaution") : undefined} />
      )}
    </div>
  );
}

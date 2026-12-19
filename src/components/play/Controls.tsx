"use client";
import { useId } from "react";
import { Segmented } from "@/components/ui/Segmented";
import { LIMITS, qtcOf, type Bundle, type PlayParams, type Rhythm } from "@/lib/play/generator";
import { PRESET_ORDER, presetOf, type PresetId } from "@/lib/play/presets";
import type { Key } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { useLens } from "@/lib/prefs/useLens";

type SliderKey = keyof typeof LIMITS;
const UNIT: Record<SliderKey, Key> = {
  hr: "play.controls.unitBpm", pr: "play.controls.unitMs", qrs: "play.controls.unitMs", qt: "play.controls.unitMs",
  st: "play.controls.unitMv", axis: "play.controls.unitDeg",
};
const fmt = (k: SliderKey, v: number) => (k === "st" ? (v > 0 ? "+" : "") + v.toFixed(2) : String(Math.round(v)));

function Slider({ k, value, onChange, disabled, note, onDrag }: {
  k: SliderKey; value: number; onChange: (v: number) => void; disabled?: boolean; note?: string; onDrag: (on: boolean) => void;
}) {
  const t = useT();
  const lens = useLens();
  const id = useId();
  const [min, max, step] = LIMITS[k];
  const shown = t(UNIT[k], { v: fmt(k, value) });
  return (
    <div className="pg-slider" data-off={disabled ? "" : undefined}>
      <div>
        <label htmlFor={id} >{t(`play.controls.${k}.label` as Key)}</label>
        <output htmlFor={id}>{shown}</output>
      </div>
      {lens === "me" && <p>{t(`play.controls.${k}.me` as Key)}</p>}
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        aria-valuetext={shown}
        onChange={(e) => onChange(Number(e.target.value))}
        onPointerDown={() => onDrag(true)}
        onPointerUp={() => onDrag(false)}
        onPointerCancel={() => onDrag(false)}
        onBlur={() => onDrag(false)}
        style={{ ["--at" as string]: `${((value - min) / (max - min)) * 100}%` }}
      />
      {note && <p>{note}</p>}
    </div>
  );
}

export function Presets({ params, onPick }: { params: PlayParams; onPick: (id: PresetId) => void }) {
  const t = useT();
  const current = presetOf(params);
  return (
    <div role="group" aria-label={t("play.presets.title")} className="pg-presets">
      <span>{t("play.presets.title")}</span>
      {PRESET_ORDER.map((id) => (
        <button key={id} type="button" aria-pressed={current === id} onClick={() => onPick(id)}
          className="pg-preset">
          {t(`play.presets.${id}` as Key)}
        </button>
      ))}
    </div>
  );
}

export function Controls({ params, set, onDrag }: { params: PlayParams; set: (p: Partial<PlayParams>) => void; onDrag: (on: boolean) => void }) {
  const t = useT();
  const lens = useLens();
  const noP = params.rhythm === "af";
  const slider = (k: SliderKey, note?: string, disabled?: boolean) => (
    <Slider k={k} value={params[k]} onChange={(v) => set({ [k]: v })} note={note} disabled={disabled} onDrag={onDrag} />
  );
  return (
    <section className="pg-exact" aria-labelledby="play-controls">
      <h2 id="play-controls" className="display-m">{t("play.controls.title")}</h2>
      <div className="pg-choice">
        <p>{t("play.controls.rhythm")}</p>
        <Segmented<Rhythm> label={t("play.controls.rhythm")} size="sm" value={params.rhythm} onChange={(rhythm) => set({ rhythm })}
          options={[
            { value: "sinus", label: t("play.controls.sinus") },
            { value: "af", label: t("play.controls.af") },
            { value: "early", label: t("play.controls.early") },
          ]} />
      </div>
      <div className="pg-sliders">
        {slider("hr")}
        {slider("pr", noP ? t("play.controls.noP") : undefined, noP)}
        {slider("qrs")}
        {slider("qt", lens !== "me" ? t("play.controls.qtc", { v: Math.round(qtcOf(params)) }) : undefined)}
        {slider("st")}
        {slider("axis")}
      </div>
      <div className="pg-choice">
        <p>{t("play.controls.bundle")}</p>
        <Segmented<Bundle> label={t("play.controls.bundle")} size="sm" value={params.bundle} onChange={(bundle) => set({ bundle })}
          options={[
            { value: "right", label: t("play.controls.right") },
            { value: "left", label: t("play.controls.left") },
            { value: "none", label: t("play.controls.none") },
          ]} />
        <p className="pg-hint">{t("play.controls.bundleHint")}</p>
      </div>
    </section>
  );
}

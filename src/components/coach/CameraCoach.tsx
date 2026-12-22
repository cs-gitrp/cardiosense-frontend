"use client";
/**
 * The camera coach: helps someone take a photo of a paper ECG that can be read. Plain on purpose: it works in every
 * state and waits for its design. It only ever hands over one File and one CoachReport; it uploads nothing.
 */
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Camera, Flashlight, FlashlightOff, ImageUp, RotateCcw } from "lucide-react";
import { PHOTO_EXT, checkPhoto } from "@/lib/cardiosense/photo";
import { LEADS } from "@/lib/coach/layouts";
import type { CoachReport } from "@/lib/coach/report";
import { realDeps, useCoach, type CoachDeps, type Phase } from "./useCoach";
import { Overlay } from "./Overlay";
import { PROBLEMS, Tips } from "./Problem";

export interface CameraCoachProps {
  /** The person accepted this photo. Give `file` to the photo reader; `report.layout` is what its `layout` takes. */
  onPhoto: (file: File, report: CoachReport) => void;
  /** Adds a Close button; the camera is off before it is called. */
  onClose?: () => void;
  /** Clinicians also see the predicted error of each lead (only when a model that passed its tests is on the site). */
  lens?: "me" | "learner" | "clinician";
  /** Take the photo by itself when it is good (the person can switch it off). Default true. */
  autoCapture?: boolean;
  /** A soft click and a short buzz when the photo is taken. Default true. */
  sound?: boolean;
  /** Every change of state, for whoever wraps this. */
  onPhase?: (k: Phase["k"]) => void;
  /** Tests only. */
  deps?: CoachDeps;
}

function click() {
  try {
    navigator.vibrate?.(18);
    const AC = window.AudioContext;
    if (!AC) return;
    const a = new AC(), o = a.createOscillator(), g = a.createGain();
    o.frequency.setValueAtTime(1100, a.currentTime);
    o.frequency.exponentialRampToValueAtTime(320, a.currentTime + 0.05);
    g.gain.setValueAtTime(0.06, a.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + 0.07);
    o.connect(g).connect(a.destination);
    o.start();
    o.stop(a.currentTime + 0.08);
    o.onended = () => void a.close();
  } catch { /* silence is fine */ }
}

function Ring({ value }: { value: number }) {
  const r = 34, c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 76 76" className="absolute inset-0 h-full w-full -rotate-90" aria-hidden>
      <circle cx={38} cy={38} r={r} fill="none" stroke="var(--line-strong)" strokeWidth={5} />
      <circle cx={38} cy={38} r={r} fill="none" stroke={value >= 1 ? "var(--ok)" : "var(--heart)"} strokeWidth={5} strokeLinecap="round"
        strokeDasharray={c} strokeDashoffset={c * (1 - value)} className="transition-[stroke-dashoffset] duration-150 motion-reduce:transition-none" />
    </svg>
  );
}

export function CameraCoach({ onPhoto, onClose, lens = "me", autoCapture = true, sound = true, onPhase, deps = realDeps }: CameraCoachProps) {
  const id = useId();
  const [auto, setAuto] = useState(autoCapture);
  const { video, phase, live, torch, slow, modelState, takeFailed, start, take, choose, toggleTorch } = useCoach({ auto, deps });
  const [size, setSize] = useState({ w: 4, h: 3 });
  const [fileError, setFileError] = useState<string | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const k = phase.k;

  useEffect(() => { onPhase?.(k); }, [k, onPhase]);
  useEffect(() => {
    // the shutter button is gone: put the keyboard and screen reader on what replaced it
    if (k === "review" || k === "problem" || k === "paused") heading.current?.focus();
  }, [k, sound]);

  const pick = useCallback((files: FileList | null) => {
    const list = Array.from(files ?? []);
    if (!list.length) return;
    const c = checkPhoto(list);
    if (!c.ok) {
      setFileError(c.kind === "too_large" ? "That file is larger than 20 MB." : c.kind === "many" ? "Choose one photo at a time." : "Choose a photo (PNG, JPG, HEIC or WebP) or a PDF.");
      return;
    }
    setFileError(null);
    void choose(list[0]);
  }, [choose]);

  const viewing = k === "starting" || k === "live" || k === "taking";
  const v = live?.verdict, q = live?.flow.quality ?? 0;
  const hint = k === "starting" ? "Starting the camera…" : k === "taking" ? "Taking the photo…" : live?.flow.hint.text ?? "Point the camera at the whole ECG page";
  const predicted = lens === "clinician" && live?.model?.leadDb ? live.model : null;

  return (
    <section aria-labelledby={`${id}-t`} className="panel p-4 sm:p-5" data-phase={k} data-testid="camera-coach">
      <div className="mb-3 flex items-start justify-between gap-3">
        <h2 id={`${id}-t`} ref={heading} tabIndex={-1} className="font-display text-lg font-semibold text-ink outline-none">
          {k === "review" ? "Use this photo?" : k === "problem" ? PROBLEMS[phase.k === "problem" ? phase.problem : "failed"].title : k === "paused" ? "The camera is paused" : k === "checking" ? "Checking your photo" : "Photograph your ECG"}
        </h2>
        {onClose && <button type="button" className="btn-ghost" onClick={onClose}>Close</button>}
      </div>

      {/* the video stays mounted, hidden when not in use, so that starting again needs no new element */}
      <div className={viewing ? "" : "hidden"}>
        <div className="relative mx-auto w-full overflow-hidden rounded-[var(--r)] bg-black" style={{ aspectRatio: `${size.w} / ${size.h}`, maxWidth: `calc(68vh * ${size.w / size.h})` }}>
          <video ref={video} playsInline muted autoPlay aria-label="Camera view" className="absolute inset-0 h-full w-full"
            onLoadedMetadata={(e) => { const t = e.currentTarget; if (t.videoWidth) setSize({ w: t.videoWidth, h: t.videoHeight }); }}
            onResize={(e) => { const t = e.currentTarget; if (t.videoWidth) setSize({ w: t.videoWidth, h: t.videoHeight }); }} />
          {k === "live" && <Overlay live={live} />}
        </div>
        <p role="status" aria-live="polite" className="mt-3 min-h-[3rem] text-center text-base font-medium text-ink" data-testid="coach-hint">{hint}</p>
        <div className="mt-2 grid grid-cols-[1fr_auto_1fr] items-center gap-3">
          <div className="justify-self-start">
            {torch.has && (
              <button type="button" className="btn-secondary" aria-pressed={torch.on} onClick={() => void toggleTorch()}>
                {torch.on ? <FlashlightOff size={16} aria-hidden /> : <Flashlight size={16} aria-hidden />} {torch.on ? "Light off" : "Light on"}
              </button>
            )}
          </div>
          <div className="relative h-[76px] w-[76px]">
            <Ring value={k === "live" ? q : 0} />
            <button type="button" disabled={k !== "live"} onClick={() => void take("manual")} aria-label="Take the photo now" aria-describedby={`${id}-q`}
              className="absolute inset-[10px] grid place-items-center rounded-full bg-heart text-[color:var(--on-heart)] disabled:opacity-50">
              <Camera size={24} aria-hidden />
            </button>
          </div>
          <p id={`${id}-q`} className="justify-self-end text-right text-xs text-ink-2">{k === "live" && live?.verdict.ready ? "Ready" : "Not ready yet"}</p>
        </div>
        <label className="mt-3 flex items-center justify-center gap-2 text-sm text-ink-2">
          <input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} className="h-4 w-4 accent-[color:var(--heart)]" /> Take it by itself when it looks good
        </label>
        {takeFailed && <p role="alert" className="mt-2 text-center text-sm text-danger">The photo couldn&apos;t be saved. Press the button to try again.</p>}
        {slow && k === "live" && <p className="mt-2 text-center text-xs text-ink-3">This device is checking more slowly: give each hint a moment.</p>}
        {v?.layout && k === "live" && <p className="mt-2 text-center text-xs text-ink-3" data-testid="coach-layout">Layout seen: {v.layout.replace("_", ", ")}</p>}
        {predicted && (
          <div className="mt-3 overflow-x-auto">
            <table className="mx-auto font-mono text-xs text-ink-2">
              <caption className="mb-1 font-sans">Expected signal-to-noise ratio of each lead once read (dB). An estimate, not a measurement.</caption>
              <thead><tr>{LEADS.filter((l) => l in predicted.leadDb!).map((l) => <th key={l} scope="col" className="px-1.5 font-medium">{l}</th>)}</tr></thead>
              <tbody><tr>{LEADS.filter((l) => l in predicted.leadDb!).map((l) => <td key={l} className="px-1.5 text-center">{predicted.leadDb![l]!.toFixed(0)}</td>)}</tr></tbody>
            </table>
          </div>
        )}
      </div>

      {phase.k === "problem" && (
        <div className="space-y-3">
          <p className="text-sm text-ink-2">{PROBLEMS[phase.problem].say}</p>
          {PROBLEMS[phase.problem].retry && <button type="button" className="btn-secondary" onClick={() => void start()}><RotateCcw size={15} aria-hidden /> Try the camera again</button>}
          <Tips />
        </div>
      )}
      {k === "paused" && (
        <div className="space-y-3">
          <p className="text-sm text-ink-2">We switched the camera off while this page was out of sight.</p>
          <button type="button" className="btn-primary" onClick={() => void start()}><Camera size={16} aria-hidden /> Turn it back on</button>
        </div>
      )}
      {phase.k === "checking" && <p role="status" className="break-words text-sm text-ink-2">Looking over {phase.name}…</p>}
      {phase.k === "review" && <Review phase={phase} onUse={() => onPhoto(phase.file, phase.report)} onRetake={() => void start()} />}

      <div className="mt-4 border-t border-line pt-3">
        <input ref={picker} type="file" accept={PHOTO_EXT.join(",")} className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => { pick(e.target.files); e.target.value = ""; }} data-testid="coach-file" />
        <button type="button" className={k === "problem" ? "btn-primary" : "btn-ghost"} disabled={k === "taking" || k === "checking"} onClick={() => picker.current?.click()}><ImageUp size={16} aria-hidden /> Choose a photo instead</button>
        {fileError && <p role="alert" className="mt-2 text-sm text-danger">{fileError}</p>}
        <p className="mt-2 text-xs text-ink-3">The camera&apos;s picture is checked on this device. Nothing is sent until you press &ldquo;Use this photo&rdquo;.
          {modelState.status === "loading" ? " Loading the photo-quality model…" : ""}</p>
      </div>
    </section>
  );
}

function Review({ phase, onUse, onRetake }: { phase: Extract<Phase, { k: "review" }>; onUse: () => void; onRetake: () => void }) {
  const { url, file, report: r } = phase;
  const [broken, setBroken] = useState(false);
  return (
    <div className="space-y-3">
      {url && !broken
        // eslint-disable-next-line @next/next/no-img-element -- a local object URL
        ? <img src={url} alt="The photo of your ECG page" onError={() => setBroken(true)} className="mx-auto max-h-[60vh] rounded-[var(--r)] border border-line" />
        : <p className="break-words rounded-[var(--r-sm)] border border-line bg-surface-2 p-3 text-sm text-ink-2">{file.name}</p>}
      {!r.checked ? <p className="text-sm text-ink-2">We can&apos;t check this kind of file here. It can still be read.</p>
        : r.warnings.length ? (
          <div className="rounded-[var(--r-sm)] border border-line bg-warn-soft p-3" data-testid="coach-warnings">
            <p className="text-sm font-semibold text-warn">This photo may be hard to read</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm text-ink">{r.warnings.map((w) => <li key={w.code}>{w.text}</li>)}</ul>
            <p className="mt-1.5 text-sm text-ink-2">You can still use it. The warning stays with the reading.</p>
          </div>
        ) : <p className="text-sm text-ok">No problems found with this photo. The reading can still get leads wrong.</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-primary" onClick={onUse}>Use this photo</button>
        <button type="button" className="btn-secondary" onClick={onRetake}><RotateCcw size={15} aria-hidden /> Take another</button>
      </div>
    </div>
  );
}

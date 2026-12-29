"use client";
/**
 * The camera coach: helps someone take a photo of a paper ECG that can be read. The viewfinder is a dark stage with
 * the hint inside it (someone holding a phone looks at the picture, not below it), corner marks that lock onto the
 * page, four checks that tick as they pass, and a shutter whose ring fills and beats when the picture is ready. It
 * only ever hands over one File and one CoachReport; it uploads nothing.
 */
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Camera, Check as Tick, Flashlight, FlashlightOff, ImageUp, RotateCcw, X } from "lucide-react";
import { PHOTO_EXT, checkPhoto } from "@/lib/cardiosense/photo";
import type { CheckName } from "@/lib/coach/checks";
import { TENDS_SHOW, TENDS_TEXT } from "@/lib/coach/score";
import type { CoachReport } from "@/lib/coach/report";
import { realDeps, useCoach, type CoachDeps, type Live, type Phase } from "./useCoach";
import { Overlay } from "./Overlay";
import { PROBLEMS, Tips } from "./Problem";
import "./coach.css";

export interface CameraCoachProps {
  /** The person accepted this photo. Give `file` to the photo reader; `report.layout` is what its `layout` takes. */
  onPhoto: (file: File, report: CoachReport) => void;
  /** Adds a Close button; the camera is off before it is called. */
  onClose?: () => void;
  /** Clinicians are also told why the learned score speaks only about kinds of picture. */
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

/** The ten checks, said as four things a person can do something about. */
const GROUPS: { label: string; of: CheckName[] }[] = [
  { label: "Whole page in view", of: ["page", "whole", "near"] },
  { label: "Straight on", of: ["upright", "level"] },
  { label: "Even light", of: ["light", "shadow", "glare"] },
  { label: "Sharp and still", of: ["sharp", "steady"] },
];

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

function Ring({ value, ready }: { value: number; ready: boolean }) {
  const r = 34, c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 76 76" className="cc-ring" aria-hidden>
      <circle cx={38} cy={38} r={r} className="cc-ring-track" />
      <circle cx={38} cy={38} r={r} className="cc-ring-fill" data-ready={ready || undefined} strokeDasharray={c} strokeDashoffset={c * (1 - value)} />
    </svg>
  );
}

function Checks({ live }: { live: Live | null }) {
  const c = live?.reading.checks;
  return (
    <ul className="cc-checks" aria-label="What the camera is checking">
      {GROUPS.map((g) => {
        const ok = !!c && g.of.every((n) => c[n].ok);
        return (
          <li key={g.label} data-ok={ok || undefined}>
            <span className="cc-tick" aria-hidden>{ok && <Tick size={11} strokeWidth={3} />}</span>
            {g.label}<span className="sr-only">{ok ? ": yes" : ": not yet"}</span>
          </li>
        );
      })}
    </ul>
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

  const was = useRef(k);
  useEffect(() => { onPhase?.(k); }, [k, onPhase]);
  useEffect(() => {
    // the shutter button is gone: put the keyboard and screen reader on what replaced it
    if (k === "review" || k === "problem" || k === "paused") heading.current?.focus();
    // the shutter's click, only for a photo the camera took (not one chosen from the device)
    if (k === "review" && was.current === "taking" && sound) click();
    was.current = k;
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
  const v = live?.verdict, q = live?.flow.quality ?? 0, ready = k === "live" && !!v?.ready;
  const hint = k === "starting" ? "Starting the camera…" : k === "taking" ? "Taking the photo…" : live?.flow.hint.text ?? "Point the camera at the whole ECG page";
  const tends = k === "live" && (live?.flow.tends ?? 0) >= TENDS_SHOW;
  const fetching = modelState.status === "loading" ? { bytes: modelState.bytes } : null;
  const title = k === "review" ? "Use this photo?" : k === "problem" ? PROBLEMS[phase.k === "problem" ? phase.problem : "failed"].title : k === "paused" ? "The camera is paused" : k === "checking" ? "Checking your photo" : "Photograph your printout";

  return (
    <section aria-labelledby={`${id}-t`} className="cc" data-phase={k} data-testid="camera-coach">
      <header className="cc-head">
        <div>
          <p className="cc-kick">The camera coach</p>
          <h2 id={`${id}-t`} ref={heading} tabIndex={-1} className="cc-title">{title}</h2>
        </div>
        {onClose && <button type="button" className="btn-ghost cc-close" onClick={onClose}><X size={16} aria-hidden /> Close</button>}
      </header>

      {/* the video stays mounted, hidden when not in use, so that starting again needs no new element */}
      <div className="cc-live" hidden={!viewing}>
        <div className="cc-view" data-ready={ready || undefined} data-taking={k === "taking" || undefined}
          style={{ aspectRatio: `${size.w} / ${size.h}`, maxWidth: `calc(min(68vh, 640px) * ${size.w / size.h})` }}>
          <video ref={video} playsInline muted autoPlay aria-label="Camera view"
            onLoadedMetadata={(e) => { const t = e.currentTarget; if (t.videoWidth) setSize({ w: t.videoWidth, h: t.videoHeight }); }}
            onResize={(e) => { const t = e.currentTarget; if (t.videoWidth) setSize({ w: t.videoWidth, h: t.videoHeight }); }} />
          {k === "live" && <Overlay live={live} />}
          {/* one steady live region for screen readers; the pill you see is redrawn on each new hint, so it rises */}
          <p role="status" aria-live="polite" className="sr-only" data-testid="coach-hint">{hint}</p>
          <p key={hint} aria-hidden className="cc-hint" data-good={ready || undefined}>{hint}</p>
          <span className="cc-flash" aria-hidden />
        </div>

        <div className="cc-bar">
          <div className="cc-side">
            {torch.has && (
              <button type="button" className="cc-chip" aria-pressed={torch.on} onClick={() => void toggleTorch()}>
                {torch.on ? <FlashlightOff size={15} aria-hidden /> : <Flashlight size={15} aria-hidden />} {torch.on ? "Light off" : "Light on"}
              </button>
            )}
          </div>
          <div className="cc-shutter" data-ready={ready || undefined}>
            <Ring value={k === "live" ? q : 0} ready={ready} />
            <button type="button" disabled={k !== "live"} onClick={() => void take("manual")} aria-label="Take the photo now" aria-describedby={`${id}-q`}>
              <Camera size={24} aria-hidden />
            </button>
          </div>
          <div className="cc-side cc-side-end">
            <p id={`${id}-q`} className="cc-ready" data-ready={ready || k === "taking" || undefined}>{k === "taking" ? "Got it" : ready ? "Ready" : "Not ready yet"}</p>
            <label className="cc-auto">
              <input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} /> Take it by itself when it looks good
            </label>
          </div>
        </div>

        <Checks live={k === "live" || k === "taking" ? live : null} />
        {takeFailed && <p role="alert" className="cc-say cc-bad">The photo couldn&rsquo;t be saved. Press the button to try again.</p>}
        {slow && k === "live" && <p className="cc-fine">This device is checking more slowly: give each hint a moment.</p>}
        {v?.layout && k === "live" && <p className="cc-fine" data-testid="coach-layout">Layout seen: {v.layout.replace("_", ", ")}</p>}
        {tends && (
          <p className="cc-say" data-testid="coach-tends">
            {TENDS_TEXT}
            {lens === "clinician" && " The learned score tells kinds of picture apart (creased, thermal, rephotographed) far better than it tells one photo of a kind from another, so it never blocks a photo or scores this one."}
          </p>
        )}
      </div>

      {phase.k === "problem" && (
        <div className="cc-card">
          <p>{PROBLEMS[phase.problem].say}</p>
          {PROBLEMS[phase.problem].retry && <button type="button" className="btn-secondary" onClick={() => void start()}><RotateCcw size={15} aria-hidden /> Try the camera again</button>}
          <Tips />
        </div>
      )}
      {k === "paused" && (
        <div className="cc-card">
          <p>We switched the camera off while this page was out of sight.</p>
          <button type="button" className="btn-primary" onClick={() => void start()}><Camera size={16} aria-hidden /> Turn it back on</button>
        </div>
      )}
      {phase.k === "checking" && <p role="status" className="cc-say">Looking over {phase.name}…</p>}
      {phase.k === "review" && <Review phase={phase} onUse={() => onPhoto(phase.file, phase.report)} onRetake={() => void start()} />}

      <footer className="cc-foot">
        <input ref={picker} type="file" accept={PHOTO_EXT.join(",")} className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => { pick(e.target.files); e.target.value = ""; }} data-testid="coach-file" />
        <button type="button" className={k === "problem" ? "btn-primary" : "btn-ghost cc-pick"} disabled={k === "taking" || k === "checking"} onClick={() => picker.current?.click()}><ImageUp size={16} aria-hidden /> Choose a photo instead</button>
        {fileError && <p role="alert" className="cc-say cc-bad">{fileError}</p>}
        <p className="cc-fine">The camera&rsquo;s picture is checked on this device. Nothing is sent until you press &ldquo;Use this photo&rdquo;.
          {fetching ? ` Fetching the learned photo check${fetching.bytes ? ` (${(fetching.bytes / 1e6).toFixed(1)} MB, once)` : ", once"}; the camera’s own checks work meanwhile.` : ""}</p>
      </footer>
    </section>
  );
}

function Review({ phase, onUse, onRetake }: { phase: Extract<Phase, { k: "review" }>; onUse: () => void; onRetake: () => void }) {
  const { url, file, report: r } = phase;
  const [broken, setBroken] = useState(false);
  return (
    <div className="cc-review">
      <div className="cc-print">
        {url && !broken
          // eslint-disable-next-line @next/next/no-img-element -- a local object URL
          ? <img src={url} alt="The photo of your ECG page" onError={() => setBroken(true)} />
          : <p className="cc-noimg">{file.name}</p>}
      </div>
      <div className="cc-verdict">
        {!r.checked ? <p className="cc-say">We can&rsquo;t check this kind of file here. It can still be read.</p>
          : r.warnings.length ? (
            <div className="cc-warn" data-testid="coach-warnings">
              <p className="cc-v-title">This photo may be hard to read</p>
              <ul>{r.warnings.map((w) => <li key={w.code}>{w.text}</li>)}</ul>
              <p className="cc-v-sub">You can still use it: the reading says plainly when it can&rsquo;t tell.</p>
            </div>
          ) : (
            <div className="cc-good">
              <p className="cc-v-title"><span className="cc-tick" aria-hidden><Tick size={12} strokeWidth={3} /></span> No problems found with this photo.</p>
              <p className="cc-v-sub">The whole page, straight on, in even light and sharp. The reading can still get leads wrong, and it will say so when it can&rsquo;t tell.</p>
            </div>
          )}
        {r.note && <p className="cc-note" data-testid="coach-note"><b>Worth knowing.</b> {r.note.replace(/,? and you can still take it\.?$/, ".")}</p>}
        <div className="cc-acts">
          <button type="button" className="btn-primary" onClick={onUse}>Use this photo</button>
          <button type="button" className="btn-secondary" onClick={onRetake}><RotateCcw size={15} aria-hidden /> Take another</button>
        </div>
      </div>
    </div>
  );
}

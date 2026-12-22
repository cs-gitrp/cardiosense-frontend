"use client";
/**
 * Runs the camera coach: opens the camera, checks frames as fast as the device allows, takes the photo when it is
 * good, checks the photo itself, and lets go of the camera whenever the person is not looking through it.
 * Nothing here sends anything anywhere: the photo leaves only through the component's onPhoto.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { isPdf } from "@/lib/cardiosense/photo";
import { hasTorch, openCamera, photoName, problemOf, setTorch, stopCamera, supportProblem, takeStill, type CameraProblem } from "@/lib/coach/camera";
import { createChecker, createModel, Pace, type Checker, type Model, type ModelState } from "@/lib/coach/engine";
import type { Reading } from "@/lib/coach/checks";
import { makeReport, uncheckedReport, type CoachReport, type HowTaken } from "@/lib/coach/report";
import { judge, startFlow, step, type Flow, type ModelReading, type Verdict } from "@/lib/coach/score";

export type Phase =
  | { k: "starting" }
  | { k: "live" }
  /** The page was hidden or the person stepped away: the camera is off. */
  | { k: "paused" }
  | { k: "problem"; problem: CameraProblem }
  | { k: "taking" }
  /** Looking over a chosen file. */
  | { k: "checking"; name: string }
  | { k: "review"; file: File; url: string | null; report: CoachReport };

export interface Live { reading: Reading; model: ModelReading | null; verdict: Verdict; flow: Flow }

export interface CoachDeps {
  support: () => CameraProblem | null;
  open: () => Promise<MediaStream>;
  checker: () => Checker;
  model: () => Model;
  still: (s: MediaStream) => Promise<Blob | null>;
  /** The video's picture now, full size. */
  grab: (v: HTMLVideoElement) => Promise<ImageBitmap>;
  encode: (v: HTMLVideoElement) => Promise<Blob>;
  decode: (b: Blob) => Promise<ImageBitmap>;
}

const JPEG_QUALITY = 0.95;
export const realDeps: CoachDeps = {
  support: () => supportProblem(),
  open: () => openCamera(),
  checker: createChecker,
  model: () => createModel(window.location.origin),
  still: (s) => takeStill(s),
  grab: (v) => createImageBitmap(v),
  encode: (v) => new Promise((resolve, reject) => {
    const c = Object.assign(document.createElement("canvas"), { width: v.videoWidth, height: v.videoHeight });
    const x = c.getContext("2d");
    if (!x) { reject(new Error("no 2D canvas")); return; }
    x.drawImage(v, 0, 0);
    c.toBlob((b) => { c.width = c.height = 0; if (b) resolve(b); else reject(new Error("the photo could not be saved")); }, "image/jpeg", JPEG_QUALITY);
  }),
  decode: (b) => createImageBitmap(b, { imageOrientation: "from-image" }),
};

const MODEL_GAP_MS = 250, MODEL_GAP_SLOW_MS = 600;
/** A still photo is kept instead of the video frame only when it really is larger. */
const STILL_GAIN = 1.2;

function soften<T>(p: Promise<T>, ms: number): Promise<T | null> {
  return Promise.race([p.catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), ms))]);
}

export function useCoach({ auto, deps = realDeps }: { auto: boolean; deps?: CoachDeps }) {
  const video = useRef<HTMLVideoElement | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const checker = useRef<Checker | null>(null);
  const model = useRef<Model | null>(null);
  const [phase, setPhaseState] = useState<Phase>({ k: "starting" });
  const phaseRef = useRef<Phase>(phase);
  const [live, setLive] = useState<Live | null>(null);
  const [torch, setTorchState] = useState<{ has: boolean; on: boolean }>({ has: false, on: false });
  const [slow, setSlow] = useState(false);
  const [modelState, setModelState] = useState<ModelState>({ status: "loading" });
  const [takeFailed, setTakeFailed] = useState(false);
  /** Grows whenever the camera opens or closes: answers from an earlier life are dropped. */
  const life = useRef(0);
  const urls = useRef<string | null>(null);
  const autoRef = useRef(auto);
  /** A photo that failed is not retried by itself over and over: the person presses the button. */
  const gaveUp = useRef(false);
  autoRef.current = auto;

  const setPhase = useCallback((p: Phase) => { phaseRef.current = p; setPhaseState(p); }, []);
  const dropUrl = useCallback(() => { if (urls.current) { URL.revokeObjectURL(urls.current); urls.current = null; } }, []);

  const letGo = useCallback(() => {
    life.current++;
    stopCamera(stream.current);
    stream.current = null;
    if (video.current) video.current.srcObject = null;
    setTorchState({ has: false, on: false });
  }, []);

  const readers = useCallback(() => {
    checker.current ??= deps.checker();
    if (!model.current) {
      model.current = deps.model();
      setModelState(model.current.state);
      model.current.onState(setModelState);
    }
    return { checker: checker.current, model: model.current };
  }, [deps]);

  /** The checks on a finished picture. */
  const lookOver = useCallback(async (b: Blob, how: HowTaken, source: CoachReport["source"]): Promise<CoachReport> => {
    const r = readers();
    const im = await deps.decode(b);
    const again = r.model.state.status === "ready" ? await deps.decode(b).catch(() => null) : null;
    const [{ reading }, m] = await Promise.all([r.checker.read(im, 0, true), again ? soften(r.model.read(again, 0), 4000) : null]);
    return makeReport({ reading, model: m, bundle: r.model.state.status === "ready" ? r.model.state.bundle : null, how, source });
  }, [deps, readers]);

  const review = useCallback((file: File, report: CoachReport) => {
    dropUrl();
    let url: string | null = null;
    if (!isPdf(file) && typeof URL.createObjectURL === "function") { url = URL.createObjectURL(file); urls.current = url; }
    setPhase({ k: "review", file, url, report });
  }, [dropUrl, setPhase]);

  const take = useCallback(async (how: "auto" | "manual") => {
    const v = video.current, s = stream.current;
    if (phaseRef.current.k !== "live" || !v || !s || !v.videoWidth) return;
    const mine = life.current;
    setTakeFailed(false);
    setPhase({ k: "taking" });
    try {
      const frame = await deps.encode(v);
      let blob = frame, report: CoachReport | null = null;
      const still = await deps.still(s);
      if (mine !== life.current) return; // hidden or closed meanwhile
      const base = await lookOver(frame, how, "video");
      if (still && /^image\/(jpeg|png)$/.test(still.type)) {
        const r = await lookOver(still, how, "photo").catch(() => null);
        const bigger = r && Math.max(r.width ?? 0, r.height ?? 0) >= STILL_GAIN * Math.max(v.videoWidth, v.videoHeight);
        // the moment the still was taken is not the moment that was checked: it must be no worse
        if (r && bigger && r.warnings.length <= base.warnings.length) { blob = still; report = r; }
      }
      if (mine !== life.current) return;
      letGo();
      const png = blob.type === "image/png";
      review(new File([blob], photoName(new Date(), png ? "png" : "jpg"), { type: png ? "image/png" : "image/jpeg" }), report ?? base);
    } catch {
      if (mine === life.current) { gaveUp.current = true; setTakeFailed(true); setPhase({ k: "live" }); }
    }
  }, [deps, letGo, lookOver, review, setPhase]);

  const start = useCallback(async () => {
    letGo();
    dropUrl();
    setLive(null);
    setTakeFailed(false);
    gaveUp.current = false;
    const known = deps.support();
    if (known) { setPhase({ k: "problem", problem: known }); return; }
    const mine = life.current;
    setPhase({ k: "starting" });
    let s: MediaStream;
    try { s = await deps.open(); } catch (e) {
      if (mine === life.current) setPhase({ k: "problem", problem: problemOf(e) });
      return;
    }
    if (mine !== life.current) { stopCamera(s); return; } // left while the browser was asking
    stream.current = s;
    s.getVideoTracks()[0]?.addEventListener("ended", () => {
      if (mine !== life.current) return;
      letGo();
      setPhase({ k: "problem", problem: "lost" });
    });
    setTorchState({ has: hasTorch(s), on: false });
    readers();
    const v = video.current;
    if (!v) { letGo(); return; }
    v.srcObject = s;
    try { await v.play(); } catch { /* autoplay rules: the muted, inline video starts by itself on a tap */ }
    if (mine === life.current) setPhase({ k: "live" });
  }, [deps, dropUrl, letGo, readers, setPhase]);

  const choose = useCallback(async (file: File) => {
    letGo();
    const mine = life.current;
    if (isPdf(file)) { review(file, uncheckedReport()); return; }
    setPhase({ k: "checking", name: file.name });
    let report: CoachReport;
    // a format this browser cannot open (HEIC, often) goes on unchecked: the server may well read it
    try { report = await lookOver(file, "chosen", "file"); } catch { report = uncheckedReport(); }
    if (mine === life.current) review(file, report);
  }, [letGo, lookOver, review, setPhase]);

  // ── the loop ───────────────────────────────────────────────────
  const isLive = phase.k === "live";
  useEffect(() => {
    if (!isLive) return;
    const mine = life.current, pace = new Pace(), { checker: ch, model: mo } = readers();
    let flow = startFlow(), lastModel: ModelReading | null = null, modelBusy = false, modelAt = -1e9, timer: ReturnType<typeof setTimeout> | undefined, stopped = false;
    const over = () => stopped || mine !== life.current || phaseRef.current.k !== "live";
    const tick = async () => {
      const t0 = performance.now(), v = video.current;
      if (over()) return;
      if (v && v.readyState >= 2 && v.videoWidth) {
        try {
          if (!modelBusy && mo.state.status === "ready" && t0 - modelAt >= (pace.slow ? MODEL_GAP_SLOW_MS : MODEL_GAP_MS)) {
            modelBusy = true;
            modelAt = t0;
            deps.grab(v).then((im) => mo.read(im, t0)).then((r) => { if (r) lastModel = r; }).catch(() => { /* the checks go on */ }).finally(() => { modelBusy = false; });
          }
          const { reading, ms } = await ch.read(await deps.grab(v), t0);
          if (over()) return;
          const now = performance.now();
          pace.add(now - t0);
          setSlow(pace.slow);
          const verdict = judge(reading, lastModel, mo.state.status === "ready" ? mo.state.bundle : null);
          flow = step(flow, verdict, t0);
          setLive({ reading, model: lastModel, verdict, flow });
          try { performance.mark?.("cs-coach-check", { detail: { ms, round: now - t0, slow: pace.slow, worst: verdict.worst, ready: verdict.ready, modelMs: lastModel?.ms ?? null } }); } catch { /* only for measuring */ }
          if (flow.capture && autoRef.current && !gaveUp.current) { void take("auto"); return; }
        } catch { /* a dropped frame: the next one will do */ }
      }
      if (!over()) timer = setTimeout(() => void tick(), pace.wait(performance.now() - t0));
    };
    void tick();
    return () => { stopped = true; clearTimeout(timer); };
  }, [isLive, deps, readers, take]);

  // ── leaving ────────────────────────────────────────────────────
  useEffect(() => {
    void start();
    const hidden = () => {
      const k = phaseRef.current.k;
      if (document.visibilityState === "hidden") {
        if (k === "live" || k === "starting" || k === "taking") { letGo(); setPhase({ k: "paused" }); }
      }
    };
    const gone = () => { if (stream.current) { letGo(); setPhase({ k: "paused" }); } };
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("pagehide", gone);
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("pagehide", gone);
      letGo();
      dropUrl();
      checker.current?.dispose();
      checker.current = null;
      model.current?.dispose();
      model.current = null;
    };
  }, [start, letGo, dropUrl, setPhase]);

  const toggleTorch = useCallback(async () => {
    const s = stream.current;
    if (!s) return;
    const on = await setTorch(s, !torch.on);
    if (s === stream.current) setTorchState((t) => ({ ...t, on }));
  }, [torch.on]);

  return useMemo(() => ({ video, phase, live, torch, slow, modelState, takeFailed, start, take, choose, toggleTorch }), [phase, live, torch, slow, modelState, takeFailed, start, take, choose, toggleTorch]);
}

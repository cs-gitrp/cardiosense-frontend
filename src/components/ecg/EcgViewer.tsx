"use client";

/**
 * <EcgViewer> - a clinical 12-lead ECG viewer on true paper geometry.
 *
 * Paper: 1 mm / 5 mm grid, 25 or 50 mm/s, 5/10/20 mm/mV, a 1 mV x 200 ms
 * calibration pulse at the start of every row. Drawn on canvas in two layers
 * (paper + traces, and a light overlay for crosshair and calipers), redrawn
 * only when something changes, and only the part that is on screen.
 */
import {
  forwardRef,
  memo,
  useCallback,
  useEffect,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import styles from "./EcgViewer.module.css";
import { normaliseAttributions } from "./attribution";
import {
  QTC_NAME, caliperLeadLabel, compareCaliper, comparisonWords, formatBpm, formatMs, formatMv, formatSeconds, measureCaliper, qtc, snapTolMm, snapToEdge, waveAt, WAVE_NAME,
  type CaliperReference, type QtcFormula,
} from "./calipers";
import { isDrawable, prepareEcg, stripSlots, type LeadSlot, type PreparedEcg } from "./data";
import {
  buildLayout,
  calibrationColumnMm,
  clamp,
  clampViewport,
  DEFAULT_GAIN,
  DEFAULT_SPEED,
  fitPxPerMm,
  GAINS,
  MAX_PX_PER_MM,
  MIN_PX_PER_MM,
  paperXForTime,
  paperXToTime,
  referenceWidthMm,
  rowHeightMm,
  screenToPaper,
  SPEEDS,
  type PaperLayout,
  type Viewport,
} from "./geometry";
import { canonicalLeadName, GRID_3X4 } from "./leads";
import { drawBase, drawOverlay, readAt, type Scene } from "./render";
import { describeRecord, formatDuration, leadGaps, listNames } from "./summary";
import { FALLBACK_COLORS, readColors, type EcgColors } from "./theme";
import type {
  Attribution,
  EcgData,
  EcgLayout,
  EcgTheme,
  EcgTool,
  EcgViewerHandle,
  Gain,
  PaperPoint,
  PaperSpeed,
} from "./types";

export interface EcgViewerProps {
  data: EcgData | null | undefined;
  /** Optional per-lead importance values drawn as a heat band under each trace. */
  attributions?: Attribution[] | null;
  /** What the attribution band means, shown in its legend. */
  attributionLabel?: string;
  theme?: EcgTheme;
  /** Short name of the record, used in the accessible summary and in exports. */
  title?: string;
  defaultLayout?: EcgLayout;
  defaultSpeed?: PaperSpeed;
  defaultGain?: Gain;
  /** Lead shown first in the single-lead layout. */
  defaultLead?: string;
  /** Lead for the 3x4 rhythm strip (default II; falls back to another recorded lead). */
  rhythmLead?: string;
  /** Cap on the paper viewport height in CSS px. Default: about the window height. */
  maxHeight?: number;
  className?: string;
  /** Point and ask: a tap or click on a trace (or the keyboard cursor in calipers mode) offers this action for that
   * lead and time (ms from the start of the recording). Without it the viewer behaves as before. */
  onAsk?: (p: AskPoint) => void;
  /** Our wave edges and intervals: caliper ends snap to the edges, and a span between two of them is compared with ours. */
  caliperRef?: CaliperReference | null;
  /** The action's words for a point, e.g. "Ask about this T wave (V2)". */
  askLabel?: (p: AskPoint) => string;
}

export interface AskPoint {
  lead: string;
  tMs: number;
}

interface ViewState {
  /** Zoom relative to "fit" (1 = the reference width fills the viewer). */
  zoomRel: number;
  panXmm: number;
  panYmm: number;
}

type Gesture =
  | { kind: "pan"; id: number; x: number; y: number; panX: number; panY: number; touch?: boolean; t?: number }
  | { kind: "measure"; id: number; a: PaperPoint; x: number; y: number }
  | { kind: "pinch"; dist: number; mid: { x: number; y: number }; vp: Viewport };

/** Pans far below zero clamp to the start of the paper (or centre it when it is narrower than the view). */
const START_VIEW: ViewState = { zoomRel: 1, panXmm: -1e9, panYmm: -1e9 };
const ZOOM_STEP = 1.25;
/** useLayoutEffect in the browser, useEffect on the server (no warning during SSR). */
const useIsoLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;
const RHYTHM_FALLBACK = ["II", "V1", "V5", "I", "III", "aVF", "V2", "V3", "V4", "V6", "aVR", "aVL"];

function useDevicePixelRatio(): number {
  const [dpr, setDpr] = useState(1);
  useEffect(() => {
    if (typeof window === "undefined") return;
    let mq: MediaQueryList | null = null;
    const update = () => {
      setDpr(window.devicePixelRatio || 1);
      mq?.removeEventListener?.("change", update);
      if (typeof window.matchMedia === "function") {
        mq = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
        mq.addEventListener?.("change", update);
      }
    };
    update();
    return () => mq?.removeEventListener?.("change", update);
  }, []);
  return dpr;
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(mq.matches);
    update();
    mq.addEventListener?.("change", update);
    return () => mq.removeEventListener?.("change", update);
  }, []);
  return reduced;
}

export const EcgViewer = forwardRef<EcgViewerHandle, EcgViewerProps>(function EcgViewer(props, ref) {
  const {
    data,
    attributions,
    attributionLabel = "Attribution",
    theme = "light",
    title = "12-lead ECG",
    defaultLayout = "3x4",
    defaultSpeed = DEFAULT_SPEED,
    defaultGain = DEFAULT_GAIN,
    defaultLead,
    rhythmLead = "II",
    maxHeight,
    className,
    onAsk,
    askLabel,
    caliperRef,
  } = props;

  // Re-prepare only when the record's content changes, not whenever a parent
  // passes a fresh wrapper object (that would also reset the view).
  const d = data && typeof data === "object" ? data : null;
  const leadsKey = Array.isArray(d?.leads) ? d.leads.join("\u0001") : String(d?.leads);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const prepared = useMemo(() => prepareEcg(data), [d ? d.fs : data, d?.signal, leadsKey]);
  const rootRef = useRef<HTMLDivElement>(null);
  const [colors, setColors] = useState<EcgColors>(FALLBACK_COLORS);

  useIsoLayoutEffect(() => {
    setColors(readColors(rootRef.current));
  }, [theme]);

  return (
    <div ref={rootRef} className={[styles.root, className].filter(Boolean).join(" ")} data-theme={theme} data-trace>
      {prepared.ok ? (
        <ViewerBody
          ecg={prepared.ecg}
          handleRef={ref}
          colors={colors}
          attributions={attributions}
          attributionLabel={attributionLabel}
          title={title}
          defaultLayout={defaultLayout}
          defaultSpeed={defaultSpeed}
          defaultGain={defaultGain}
          defaultLead={defaultLead}
          rhythmLead={rhythmLead}
          maxHeight={maxHeight}
          onAsk={onAsk}
          askLabel={askLabel}
          caliperRef={caliperRef ?? null}
        />
      ) : (
        <EmptyState title={prepared.title} detail={prepared.detail} handleRef={ref} />
      )}
    </div>
  );
});

function EmptyState({
  title,
  detail,
  handleRef,
}: {
  title: string;
  detail: string;
  handleRef: React.ForwardedRef<EcgViewerHandle>;
}) {
  const uid = useId().replace(/:/g, "");
  useImperativeHandle(handleRef, () => ({
    exportPng: () => Promise.reject(new Error("There is no ECG to export.")),
    resetView: () => {},
  }));
  return (
    <div className={styles.empty} role="status">
      <svg className={styles.emptyArt} viewBox="0 0 120 56" aria-hidden="true">
        <defs>
          <pattern id={`${uid}-grid`} width="6" height="6" patternUnits="userSpaceOnUse">
            <path d="M6 0H0V6" fill="none" stroke="currentColor" strokeOpacity="0.18" />
          </pattern>
        </defs>
        <rect x="0.5" y="0.5" width="119" height="55" rx="3" fill={`url(#${uid}-grid)`} stroke="currentColor" strokeOpacity="0.3" />
        <path
          d="M8 34h14l3-4 3 4h6l3 8 4-26 4 22 3-4h10"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path d="M74 34h6M86 34h6M98 34h6" stroke="currentColor" strokeOpacity="0.45" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
      <p className={styles.emptyTitle}>{title}</p>
      <p className={styles.emptyDetail}>{detail}</p>
    </div>
  );
}

interface BodyProps {
  ecg: PreparedEcg;
  handleRef: React.ForwardedRef<EcgViewerHandle>;
  colors: EcgColors;
  attributions?: Attribution[] | null;
  attributionLabel: string;
  title: string;
  defaultLayout: EcgLayout;
  defaultSpeed: PaperSpeed;
  defaultGain: Gain;
  defaultLead?: string;
  rhythmLead: string;
  maxHeight?: number;
  onAsk?: (p: AskPoint) => void;
  /** Our wave edges and intervals: caliper ends snap to the edges, and a span between two of them is compared with ours. */
  caliperRef?: CaliperReference | null;
  askLabel?: (p: AskPoint) => string;
}

function pickLeadLabel(slots: LeadSlot[], wanted: string | undefined): string {
  if (wanted) {
    const std = canonicalLeadName(wanted);
    const hit = slots.find((s) => (std ? s.label === std : s.label.toUpperCase() === wanted.trim().toUpperCase()));
    if (hit) return hit.label;
  }
  const ii = slots.find((s) => s.label === "II" && isDrawable(s.lead));
  return (ii ?? slots.find((s) => isDrawable(s.lead)) ?? slots[0]).label;
}

function ViewerBody(props: BodyProps) {
  const { ecg, colors, attributions, attributionLabel, title, rhythmLead, maxHeight, handleRef } = props;
  const uid = useId();
  const helpId = `${uid}-help`;
  const dpr = useDevicePixelRatio();
  const reducedMotion = usePrefersReducedMotion();

  const strips = useMemo(() => stripSlots(ecg), [ecg]);
  const hasStandard = ecg.byStandard.size > 0;
  // 3x4 needs at least one standard lead with a trace; otherwise it would be a blank sheet.
  const can3x4 = Array.from(ecg.byStandard.values()).some((l) => isDrawable(l));
  const extraLeads = ecg.leads.filter((l) => !l.canonical && l.status === "ok").map((l) => l.label);

  const [layoutChoice, setLayoutChoice] = useState<EcgLayout>(props.defaultLayout);
  const [speed, setSpeed] = useState<PaperSpeed>(props.defaultSpeed);
  const [gain, setGain] = useState<Gain>(props.defaultGain);
  const [leadChoice, setLeadChoice] = useState<string>(() => pickLeadLabel(strips, props.defaultLead));
  const [tool, setTool] = useState<EcgTool>("pan");
  const [showAttr, setShowAttr] = useState(true);
  const [view, setView] = useState<ViewState>(START_VIEW);
  const [caliper, setCaliper] = useState<{ a: PaperPoint; b: PaperPoint } | null>(null);
  const [hover, setHover] = useState<PaperPoint | null>(null);
  const [kbCursor, setKbCursor] = useState<PaperPoint | null>(null);
  const [kbAnchor, setKbAnchor] = useState<PaperPoint | null>(null);
  /** Point and ask: the last point tapped or clicked on a trace. */
  const [pinned, setPinned] = useState<PaperPoint | null>(null);
  // the last tap on a trace: the wave it fell in is outlined (needs our edges)
  const [tapped, setTapped] = useState<PaperPoint | null>(null);
  const asking = useRef(props.onAsk);
  asking.current = props.onAsk;
  const [width, setWidth] = useState(0);
  const [autoMaxH, setAutoMaxH] = useState(760);
  const [announce, setAnnounce] = useState("");
  const [fontsTick, setFontsTick] = useState(0);

  // A record without standard lead names cannot fill a 3x4 sheet.
  const layoutName: EcgLayout = layoutChoice === "3x4" && !can3x4 ? "12x1" : layoutChoice;

  // The chosen lead must exist in this record (the data can change under us).
  useEffect(() => {
    if (!strips.some((s) => s.label === leadChoice)) setLeadChoice(pickLeadLabel(strips, props.defaultLead));
  }, [strips, leadChoice, props.defaultLead]);

  // A new record starts at the beginning, without old measurements.
  useEffect(() => {
    setView(START_VIEW);
    setCaliper(null);
    setHover(null);
    setKbCursor(null);
    setKbAnchor(null);
  }, [ecg]);

  const rhythmSlot = useMemo<LeadSlot | null>(() => {
    const wanted = canonicalLeadName(rhythmLead) ?? "II";
    for (const name of [wanted, ...RHYTHM_FALLBACK]) {
      const std = canonicalLeadName(name);
      const lead = std ? ecg.byStandard.get(std) : undefined;
      if (std && isDrawable(lead)) return { label: std, lead };
    }
    return { label: wanted, lead: ecg.byStandard.get(wanted) ?? null };
  }, [ecg, rhythmLead]);

  const paper: PaperLayout<LeadSlot> = useMemo(() => {
    const base = { duration: ecg.duration, speed, gain };
    if (layoutName === "3x4") {
      const grid = GRID_3X4.map((row) => row.map((std) => ({ label: std, lead: ecg.byStandard.get(std) ?? null })));
      return buildLayout<LeadSlot>({ layout: "3x4", ...base, grid, rhythm: rhythmSlot });
    }
    if (layoutName === "single") {
      const strip = strips.find((s) => s.label === leadChoice) ?? strips[0];
      return buildLayout<LeadSlot>({ layout: "single", ...base, strip });
    }
    return buildLayout<LeadSlot>({ layout: "12x1", ...base, strips });
  }, [ecg, layoutName, speed, gain, strips, leadChoice, rhythmSlot]);

  const attrNorm = useMemo(() => normaliseAttributions(attributions, ecg), [attributions, ecg]);
  const hasAttributions = Array.isArray(attributions) && attributions.length > 0;

  const scene: Scene = useMemo(
    () => ({ layout: paper, ecg, attr: hasAttributions && showAttr ? attrNorm : null, colors }),
    [paper, ecg, hasAttributions, showAttr, attrNorm, colors],
  );

  // ── Sizing ──────────────────────────────────────────────────────────────
  const frameRef = useRef<HTMLDivElement>(null);
  const baseRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);

  useIsoLayoutEffect(() => {
    const el = frameRef.current;
    if (!el) return;
    const measure = () => setWidth(Math.max(0, Math.floor(el.clientWidth)));
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const update = () => setAutoMaxH(Math.max(360, Math.round(window.innerHeight * 0.92)));
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  useEffect(() => {
    const fonts = typeof document !== "undefined" ? document.fonts : undefined;
    if (!fonts?.ready) return;
    let alive = true;
    fonts.ready.then(() => alive && setFontsTick((t) => t + 1));
    return () => {
      alive = false;
    };
  }, []);

  const maxH = maxHeight ?? autoMaxH;
  const fit = fitPxPerMm(width, referenceWidthMm(layoutName, ecg.duration));

  const computeVp = useCallback(
    (v: ViewState): Viewport => {
      const s = clamp(fit * v.zoomRel, MIN_PX_PER_MM, MAX_PX_PER_MM);
      const heightPx = Math.max(1, Math.round(Math.min(paper.heightMm * s, maxH)));
      return clampViewport(
        { pxPerMm: s, panXmm: v.panXmm, panYmm: v.panYmm, widthPx: Math.max(1, width), heightPx },
        paper.widthMm,
        paper.heightMm,
      );
    },
    [fit, paper, maxH, width],
  );
  const vp = useMemo(() => computeVp(view), [computeVp, view]);
  const toView = useCallback(
    (v: Pick<Viewport, "pxPerMm" | "panXmm" | "panYmm">): ViewState => ({
      zoomRel: v.pxPerMm / fit,
      panXmm: v.panXmm,
      panYmm: v.panYmm,
    }),
    [fit],
  );

  // Current values for event handlers, which outlive renders.
  const live = useRef({ vp, paper, scene, computeVp, toView, tool, caliper, kbCursor, kbAnchor, layoutName, speed, gain });
  live.current = { vp, paper, scene, computeVp, toView, tool, caliper, kbCursor, kbAnchor, layoutName, speed, gain };
  // caliper ends snap to our wave edges when they come within SNAP_PX of one
  const refRef = useRef(props.caliperRef);
  refRef.current = props.caliperRef;
  const [snapOn, setSnapOn] = useState(true);
  const snapRef = useRef(snapOn);
  snapRef.current = snapOn;
  const snap = (pt: PaperPoint, v: Viewport = live.current.vp): PaperPoint => {
    const r = snapRef.current ? refRef.current : null;
    return r ? snapToEdge(live.current.paper, pt, r.edges, snapTolMm(v.pxPerMm, live.current.paper.speed))?.pt ?? pt : pt;
  };
  const said = (a: PaperPoint, b: PaperPoint) => {
    const m = measureCaliper(live.current.paper, a, b), c = compareCaliper(live.current.paper, a, b, refRef.current);
    return `Calipers: ${formatMs(m.dtMs)}, ${formatBpm(m.bpm)}, ${formatMv(m.dMv, true)}.${c ? ` ${comparisonWords(c)}` : ""}`;
  };

  /** Set the view and update the live copy at once, so quick successive events (wheel, drag) build on each other. */
  const applyView = useCallback((v: ViewState) => {
    live.current.vp = live.current.computeVp(v);
    setView(v);
  }, []);

  // ── Drawing (only when something it depends on changes) ─────────────────
  const sizeCanvas = useCallback(
    (c: HTMLCanvasElement | null) => {
      if (!c) return null;
      const w = Math.round(vp.widthPx * dpr);
      const h = Math.round(vp.heightPx * dpr);
      if (c.width !== w) c.width = w;
      if (c.height !== h) c.height = h;
      c.style.width = `${vp.widthPx}px`;
      c.style.height = `${vp.heightPx}px`;
      return c.getContext("2d");
    },
    [vp.widthPx, vp.heightPx, dpr],
  );

  useEffect(() => {
    if (width <= 0) return;
    const ctx = sizeCanvas(baseRef.current);
    if (ctx) drawBase(ctx, scene, vp, dpr);
  }, [scene, vp, dpr, width, sizeCanvas, fontsTick]);

  const hoverPoint = hover ?? kbCursor;
  const tappedWave = useMemo(() => {
    if (!tapped || !props.caliperRef) return null;
    const rd = readAt(scene, tapped), w = rd ? waveAt(props.caliperRef.edges, rd.t) : null;
    return w ? { from: w.from, to: w.to, at: tapped, label: `${WAVE_NAME[w.kind]} · ${Math.round((w.to - w.from) * 1000)} ms` } : null;
  }, [tapped, scene, props.caliperRef]);
  useEffect(() => {
    if (width <= 0) return;
    const ctx = sizeCanvas(overlayRef.current);
    if (ctx) drawOverlay(ctx, scene, vp, dpr, { hover: hoverPoint, caliper, wave: tappedWave });
  }, [scene, vp, dpr, width, sizeCanvas, hoverPoint, caliper, fontsTick, tappedWave]);

  // ── View changes ────────────────────────────────────────────────────────
  const animRef = useRef<number | null>(null);
  const stopAnim = useCallback(() => {
    if (animRef.current !== null && typeof cancelAnimationFrame === "function") cancelAnimationFrame(animRef.current);
    animRef.current = null;
  }, []);
  useEffect(() => stopAnim, [stopAnim]);

  const animateTo = useCallback(
    (target: ViewState) => {
      stopAnim();
      const { vp: cur, toView: tv, computeVp: cv } = live.current;
      const from = tv(cur);
      const to = tv(cv(target));
      if (reducedMotion || typeof requestAnimationFrame !== "function") {
        applyView(to);
        return;
      }
      const t0 = performance.now();
      const dur = 220;
      const step = (now: number) => {
        const k = Math.min(1, (now - t0) / dur);
        const ease = k >= 1 ? 1 : 1 - Math.pow(2, -10 * k);
        applyView({
          zoomRel: Math.exp(Math.log(from.zoomRel) + (Math.log(to.zoomRel) - Math.log(from.zoomRel)) * ease),
          panXmm: from.panXmm + (to.panXmm - from.panXmm) * ease,
          panYmm: from.panYmm + (to.panYmm - from.panYmm) * ease,
        });
        animRef.current = k < 1 ? requestAnimationFrame(step) : null;
      };
      animRef.current = requestAnimationFrame(step);
    },
    [reducedMotion, stopAnim],
  );

  /** View after zooming by `factor`, keeping screen point (fx, fy) still. */
  const zoomTarget = useCallback((factor: number, fx?: number, fy?: number): ViewState => {
    const { vp: cur, computeVp: cv, toView: tv } = live.current;
    const s2 = clamp(cur.pxPerMm * factor, MIN_PX_PER_MM, MAX_PX_PER_MM);
    const focusX = fx ?? cur.widthPx / 2;
    const focusY = fy ?? cur.heightPx / 2;
    const anchor = screenToPaper(focusX, focusY, cur);
    return tv(cv(tv({ pxPerMm: s2, panXmm: anchor.xMm - focusX / s2, panYmm: anchor.yMm - focusY / s2 })));
  }, []);

  const zoomBy = useCallback(
    (factor: number, animate: boolean, fx?: number, fy?: number) => {
      const target = zoomTarget(factor, fx, fy);
      if (animate) animateTo(target);
      else {
        stopAnim();
        applyView(target);
      }
      return target;
    },
    [zoomTarget, animateTo, stopAnim],
  );

  const resetView = useCallback(() => animateTo(START_VIEW), [animateTo]);

  const panBy = useCallback(
    (dxMm: number, dyMm: number) => {
      stopAnim();
      const { vp: cur, computeVp: cv, toView: tv } = live.current;
      applyView(tv(cv(tv({ ...cur, panXmm: cur.panXmm + dxMm, panYmm: cur.panYmm + dyMm }))));
    },
    [stopAnim],
  );

  const clearMeasure = () => {
    setCaliper(null);
    setKbCursor(null);
    setKbAnchor(null);
  };

  // Settings that reshape the paper keep the same moment at the left edge.
  const changeSpeed = (s: PaperSpeed) => {
    if (s === speed) return;
    const atStart = vp.panXmm <= calibrationColumnMm(speed) + 1e-6;
    const t = paperXToTime(paper, Math.max(0, vp.panXmm));
    setSpeed(s);
    clearMeasure();
    stopAnim();
    setView((v) => ({ ...v, panXmm: atStart ? -1e9 : paperXForTime(layoutName, t, s) }));
  };
  const changeGain = (g: Gain) => {
    if (g === gain) return;
    const single = layoutName === "single";
    const ratio = rowHeightMm(g, single) / rowHeightMm(gain, single);
    setGain(g);
    clearMeasure();
    stopAnim();
    setView((v) => ({ ...v, panYmm: v.panYmm * ratio }));
  };
  const changeLayout = (l: EcgLayout) => {
    if (l === layoutChoice) return;
    setLayoutChoice(l);
    clearMeasure();
    stopAnim();
    setView(START_VIEW);
  };
  const changeLead = (label: string) => {
    setLeadChoice(label);
    clearMeasure();
  };

  // ── Pointer input ───────────────────────────────────────────────────────
  const gesture = useRef<Gesture | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());

  const localPoint = (e: { clientX: number; clientY: number }) => {
    const rect = overlayRef.current?.getBoundingClientRect();
    return { x: e.clientX - (rect?.left ?? 0), y: e.clientY - (rect?.top ?? 0) };
  };

  /** (Re)start a pinch from the first two pointers down and the current view, whenever the set of pointers changes. */
  const startPinch = () => {
    const pts = Array.from(pointers.current.values());
    if (pts.length < 2) return;
    const [a, b] = pts;
    gesture.current = {
      kind: "pinch",
      dist: Math.hypot(a.x - b.x, a.y - b.y) || 1,
      mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
      vp: live.current.vp,
    };
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0 && e.button !== 1) return;
    frameRef.current?.focus({ preventScroll: true });
    stopAnim();
    const p = localPoint(e);
    pointers.current.set(e.pointerId, p);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* the pointer is already gone */
    }
    if (pointers.current.size >= 2) {
      if (gesture.current?.kind === "measure") setCaliper(null);
      startPinch();
      setHover(null);
      return;
    }
    const measuring = e.button === 0 && (live.current.tool === "measure" || e.shiftKey || e.altKey);
    if (measuring) {
      const a = snap(screenToPaper(p.x, p.y, live.current.vp));
      gesture.current = { kind: "measure", id: e.pointerId, a, x: p.x, y: p.y };
      setCaliper({ a, b: a });
      setKbAnchor(null);
    } else {
      const cur = live.current.vp;
      gesture.current = {
        kind: "pan",
        id: e.pointerId,
        x: p.x,
        y: p.y,
        panX: cur.panXmm,
        panY: cur.panYmm,
        touch: e.pointerType !== "mouse",
        t: performance.now(),
      };
    }
    if (e.pointerType !== "mouse") setHover(null);
    if (e.pointerType === "mouse") e.preventDefault();
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const p = localPoint(e);
    // A mouse drag whose button-up we never saw (focus lost, menu opened) ends here.
    if (e.pointerType === "mouse" && e.buttons === 0 && pointers.current.has(e.pointerId)) {
      pointers.current.delete(e.pointerId);
      if (gesture.current?.kind !== "pinch") gesture.current = null;
    }
    if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, p);
    const g = gesture.current;
    const { vp: cur, computeVp: cv, toView: tv } = live.current;
    if (g?.kind === "pinch") {
      const pts = Array.from(pointers.current.values());
      if (pts.length < 2) return;
      const [a, b] = pts;
      const dist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const s2 = clamp(g.vp.pxPerMm * (dist / g.dist), MIN_PX_PER_MM, MAX_PX_PER_MM);
      const anchor = screenToPaper(g.mid.x, g.mid.y, g.vp);
      applyView(tv(cv(tv({ pxPerMm: s2, panXmm: anchor.xMm - mid.x / s2, panYmm: anchor.yMm - mid.y / s2 }))));
      return;
    }
    if (g?.kind === "pan" && g.id === e.pointerId) {
      applyView(
        tv(cv(tv({ ...cur, panXmm: g.panX - (p.x - g.x) / cur.pxPerMm, panYmm: g.panY - (p.y - g.y) / cur.pxPerMm }))),
      );
      return;
    }
    if (g?.kind === "measure" && g.id === e.pointerId) {
      setCaliper({ a: g.a, b: snap(screenToPaper(p.x, p.y, cur), cur) });
    }
    if (e.pointerType === "mouse" || e.pointerType === "pen") {
      setHover(screenToPaper(p.x, p.y, cur));
      setKbCursor(null);
    }
  };

  const endPointer = (e: React.PointerEvent<HTMLCanvasElement>, cancelled: boolean) => {
    pointers.current.delete(e.pointerId);
    const g = gesture.current;
    if (g?.kind === "measure" && g.id === e.pointerId) {
      const p = localPoint(e);
      const moved = Math.hypot(p.x - g.x, p.y - g.y);
      if (cancelled || moved < 3) {
        setCaliper(null);
      } else {
        const b = snap(screenToPaper(p.x, p.y, live.current.vp));
        setCaliper({ a: g.a, b });
        setAnnounce(said(g.a, b));
      }
      gesture.current = null;
      return;
    }
    if (g?.kind === "pinch") {
      const rest = Array.from(pointers.current.entries());
      if (rest.length >= 2) startPinch();
      else if (rest.length === 1) {
        const [id, pt] = rest[0];
        const cur = live.current.vp;
        gesture.current = { kind: "pan", id, x: pt.x, y: pt.y, panX: cur.panXmm, panY: cur.panYmm };
      } else if (rest.length === 0) gesture.current = null;
      return;
    }
    if (g?.kind === "pan" && g.id === e.pointerId) {
      // A quick tap with a finger or pen reads the trace there (touch has no hover).
      const p = localPoint(e);
      const tap = !cancelled && Math.hypot(p.x - g.x, p.y - g.y) < (g.touch ? 8 : 4) && performance.now() - (g.t ?? 0) < 500;
      if (tap && g.touch) setHover(screenToPaper(p.x, p.y, live.current.vp));
      // ...and, with point and ask on, a tap or a click keeps that point to ask about
      if (tap && asking.current) setPinned(screenToPaper(p.x, p.y, live.current.vp));
      if (tap && refRef.current) {
        const at = screenToPaper(p.x, p.y, live.current.vp), rd = readAt(live.current.scene, at);
        const w = rd ? waveAt(refRef.current.edges, rd.t) : null;
        setTapped(w ? at : null);
        if (w) setAnnounce(`${rd!.label}: our ${WAVE_NAME[w.kind]}, ${Math.round((w.to - w.from) * 1000)} ms on this beat.`);
      }
      gesture.current = null;
    }
  };

  // Wheel: Ctrl/Cmd + wheel (and trackpad pinch, which arrives as ctrl+wheel) zooms.
  // Sideways scrolling or Shift + wheel moves along the paper. Plain vertical
  // scrolling moves the paper only while it still can, then the page scrolls.
  useEffect(() => {
    const el = overlayRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
      const dx = e.deltaX * unit;
      const dy = e.deltaY * unit;
      const cur = live.current.vp;
      const pp = live.current.paper;
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const rect = el.getBoundingClientRect();
        zoomBy(Math.exp(-clamp(dy, -200, 200) * 0.0025), false, e.clientX - rect.left, e.clientY - rect.top);
        return;
      }
      const horizontal = e.shiftKey ? dx || dy : Math.abs(dx) > Math.abs(dy) ? dx : 0;
      if (horizontal) {
        const maxX = pp.widthMm - cur.widthPx / cur.pxPerMm;
        const canMove = maxX > 0 && ((horizontal > 0 && cur.panXmm < maxX - 1e-6) || (horizontal < 0 && cur.panXmm > 1e-6));
        if (canMove) {
          e.preventDefault();
          panBy(horizontal / cur.pxPerMm, 0);
        }
        return;
      }
      const maxY = pp.heightMm - cur.heightPx / cur.pxPerMm;
      const canMoveY = maxY > 0 && ((dy > 0 && cur.panYmm < maxY - 1e-6) || (dy < 0 && cur.panYmm > 1e-6));
      if (canMoveY) {
        e.preventDefault();
        panBy(0, dy / cur.pxPerMm);
      }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [zoomBy, panBy]);

  // ── Keyboard ────────────────────────────────────────────────────────────
  const ensureVisible = useCallback((pt: PaperPoint) => {
    const { vp: cur, computeVp: cv, toView: tv } = live.current;
    const viewW = cur.widthPx / cur.pxPerMm;
    const viewH = cur.heightPx / cur.pxPerMm;
    const mx = Math.min(10, viewW / 4);
    const my = Math.min(5, viewH / 4);
    let px = cur.panXmm;
    let py = cur.panYmm;
    if (pt.xMm < px + mx) px = pt.xMm - mx;
    if (pt.xMm > px + viewW - mx) px = pt.xMm - viewW + mx;
    if (pt.yMm < py + my) py = pt.yMm - my;
    if (pt.yMm > py + viewH - my) py = pt.yMm - viewH + my;
    if (px !== cur.panXmm || py !== cur.panYmm) applyView(tv(cv(tv({ ...cur, panXmm: px, panYmm: py }))));
  }, []);

  /** Where the keyboard cursor first appears: the baseline of the panel in the middle of the view. */
  const startCursor = (): PaperPoint => {
    const { vp: cur, paper: pp } = live.current;
    const midX = cur.panXmm + cur.widthPx / cur.pxPerMm / 2;
    const topY = Math.max(0, cur.panYmm);
    const panel =
      pp.panels.find((p) => midX >= p.xMm && midX < p.xMm + p.widthMm && p.yMm + p.heightMm > topY) ??
      pp.panels.find((p) => p.yMm + p.heightMm > topY) ??
      pp.panels[0];
    return { xMm: clamp(midX, panel.xMm, panel.xMm + panel.widthMm - 0.01), yMm: panel.baselineMm };
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return;
    if (e.altKey || e.metaKey || e.ctrlKey) return;
    const cur = live.current.vp;
    const pp = live.current.paper;
    const viewW = cur.widthPx / cur.pxPerMm;
    const viewH = cur.heightPx / cur.pxPerMm;
    const measuring = live.current.tool === "measure";
    const key = e.key;

    if (measuring && (key === "ArrowLeft" || key === "ArrowRight" || key === "ArrowUp" || key === "ArrowDown")) {
      e.preventDefault();
      const stepMm = e.shiftKey ? 5 : 1;
      const c = live.current.kbCursor ?? startCursor();
      const next = { ...c };
      if (live.current.kbCursor) {
        if (key === "ArrowLeft") next.xMm -= stepMm;
        if (key === "ArrowRight") next.xMm += stepMm;
        if (key === "ArrowUp") next.yMm -= stepMm;
        if (key === "ArrowDown") next.yMm += stepMm;
      }
      next.xMm = clamp(next.xMm, 0, pp.widthMm);
      next.yMm = clamp(next.yMm, 0, pp.heightMm - 0.01);
      setHover(null);
      setKbCursor(next);
      if (live.current.kbAnchor) setCaliper({ a: live.current.kbAnchor, b: next });
      const rd = readAt(live.current.scene, next);
      setAnnounce(
        rd ? `${rd.label}, ${formatSeconds(rd.t)}, ${rd.mv === null ? "no signal" : formatMv(rd.mv, true)}` : "Outside the leads",
      );
      ensureVisible(next);
      return;
    }
    if (measuring && (key === "Enter" || key === " ")) {
      e.preventDefault();
      const c = snap(live.current.kbCursor ?? startCursor());
      setKbCursor(c);
      if (!live.current.kbAnchor) {
        setKbAnchor(c);
        setCaliper({ a: c, b: c });
        setAnnounce("First caliper point set. Move with the arrow keys, then press Enter again.");
      } else {
        const a = live.current.kbAnchor;
        setCaliper({ a, b: c });
        setKbAnchor(null);
        setAnnounce(said(a, c));
      }
      return;
    }

    switch (key) {
      case "ArrowLeft":
      case "ArrowRight": {
        if (pp.widthMm - viewW <= 0) return;
        e.preventDefault();
        panBy((key === "ArrowLeft" ? -1 : 1) * viewW * (e.shiftKey ? 0.9 : 0.1), 0);
        return;
      }
      case "ArrowUp":
      case "ArrowDown": {
        if (pp.heightMm - viewH <= 0) return;
        e.preventDefault();
        panBy(0, (key === "ArrowUp" ? -1 : 1) * viewH * (e.shiftKey ? 0.9 : 0.15));
        return;
      }
      case "Home":
        e.preventDefault();
        panBy(-1e9, 0);
        return;
      case "End":
        e.preventDefault();
        panBy(1e9, 0);
        return;
      case "+":
      case "=": {
        e.preventDefault();
        const t = zoomBy(ZOOM_STEP, true);
        setAnnounce(`Zoom ${Math.round(t.zoomRel * 100)} percent.`);
        return;
      }
      case "-":
      case "_": {
        e.preventDefault();
        const t = zoomBy(1 / ZOOM_STEP, true);
        setAnnounce(`Zoom ${Math.round(t.zoomRel * 100)} percent.`);
        return;
      }
      case "0":
        e.preventDefault();
        resetView();
        setAnnounce("View reset.");
        return;
      case "m":
      case "M":
        e.preventDefault();
        setTool((t) => (t === "measure" ? "pan" : "measure"));
        setKbAnchor(null);
        setKbCursor(null);
        setAnnounce(
          measuring
            ? "Move tool. Arrow keys move the paper."
            : "Calipers on. Arrow keys move a cursor, Enter sets each end.",
        );
        return;
      case "Escape":
        setPinned(null);
        setTapped(null);
        if (live.current.caliper || live.current.kbCursor) {
          e.preventDefault();
          clearMeasure();
          setAnnounce("Calipers cleared.");
        }
        return;
    }
  };

  // ── Export ──────────────────────────────────────────────────────────────
  useImperativeHandle(
    handleRef,
    () => ({
      exportPng: () =>
        new Promise<Blob>((resolve, reject) => {
          const { vp: cur, scene: sc, caliper: cal, paper: pp } = live.current;
          const scale = 2;
          const footer = 28;
          const W = Math.round(cur.widthPx * scale);
          const Hp = Math.round(cur.heightPx * scale);
          const out = document.createElement("canvas");
          out.width = W;
          out.height = Hp + footer * scale;
          const ctx = out.getContext("2d");
          if (!ctx) return reject(new Error("This browser cannot draw the export."));
          drawBase(ctx, sc, cur, scale);
          if (cal) {
            const ov = document.createElement("canvas");
            ov.width = W;
            ov.height = Hp;
            const octx = ov.getContext("2d");
            if (octx) {
              drawOverlay(octx, sc, cur, scale, { hover: null, caliper: cal });
              ctx.setTransform(1, 0, 0, 1, 0, 0);
              ctx.drawImage(ov, 0, 0);
            }
          }
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.fillStyle = sc.colors.desk;
          ctx.fillRect(0, Hp, W, footer * scale);
          ctx.fillStyle = sc.colors.muted;
          ctx.font = `500 ${11 * scale}px ${sc.colors.font}`;
          ctx.textBaseline = "middle";
          const t0 = paperXToTime(pp, Math.max(0, cur.panXmm));
          const t1 = paperXToTime(pp, Math.min(pp.widthMm, cur.panXmm + cur.widthPx / cur.pxPerMm));
          const text = [
            title,
            `${pp.speed} mm/s`,
            `${pp.gain} mm/mV`,
            `${t0.toFixed(1)}–${t1.toFixed(1)} s of ${formatDuration(sc.ecg.duration)}`,
            `${Math.round(sc.ecg.fs)} Hz`,
          ].join("  ·  ");
          ctx.fillText(text, 10 * scale, Hp + (footer * scale) / 2);
          if (typeof out.toBlob !== "function") return reject(new Error("This browser cannot export PNG."));
          out.toBlob((b) => (b ? resolve(b) : reject(new Error("PNG export failed."))), "image/png");
        }),
      resetView,
    }),
    [resetView, title],
  );

  // ── Readouts ────────────────────────────────────────────────────────────
  const reading = useMemo(() => (hoverPoint ? readAt(scene, hoverPoint) : null), [scene, hoverPoint]);
  // a point kept for asking belongs to the paper it was tapped on: a new layout, speed or gain drops it
  useEffect(() => { setPinned(null); setTapped(null); }, [paper]);
  const askPoint = useMemo(() => {
    if (!props.onAsk) return null;
    const pt = pinned ?? kbCursor;
    const r = pt ? readAt(scene, pt) : null;
    return r && r.mv !== null ? { lead: r.label, tMs: Math.round(r.t * 1000) } : null;
  }, [props.onAsk, pinned, kbCursor, scene]);
  const measure = useMemo(() => {
    if (!caliper) return null;
    const moved = Math.abs(caliper.a.xMm - caliper.b.xMm) + Math.abs(caliper.a.yMm - caliper.b.yMm);
    if (moved < 0.05) return null;
    return { ...measureCaliper(paper, caliper.a, caliper.b), lead: caliperLeadLabel(paper, caliper.a), cmp: compareCaliper(paper, caliper.a, caliper.b, props.caliperRef) };
  }, [caliper, paper, props.caliperRef]);
  const [qtcF, setQtcF] = useState<QtcFormula>("fridericia");

  const tStart = paperXToTime(paper, Math.max(0, vp.panXmm));
  const tEnd = paperXToTime(paper, Math.min(paper.widthMm, vp.panXmm + vp.widthPx / vp.pxPerMm));
  const canPanX = paper.widthMm > vp.widthPx / vp.pxPerMm + 1e-6;
  const paperTallerThanView = paper.heightMm * vp.pxPerMm > vp.heightPx + 0.5;
  const zoomPct = Math.round((vp.pxPerMm / fit) * 100);
  const singleLabel = layoutName === "single" ? (strips.find((s) => s.label === leadChoice) ?? strips[0]).label : undefined;
  const summary = describeRecord({ ecg, title, layout: layoutName, speed, gain, singleLead: singleLabel });
  const gaps = useMemo(() => leadGaps(ecg), [ecg]);
  const leadTotal = hasStandard ? 12 + ecg.leads.filter((l) => !l.canonical).length : ecg.leads.length;
  const leadOk = ecg.leads.filter((l) => l.status === "ok").length;

  const onTool = useCallback((t: EcgTool) => {
    setTool(t);
    setKbAnchor(null);
    setKbCursor(null);
  }, []);
  const onZoomIn = useCallback(() => zoomBy(ZOOM_STEP, true), [zoomBy]);
  const onZoomOut = useCallback(() => zoomBy(1 / ZOOM_STEP, true), [zoomBy]);
  const onToggleAttr = useCallback(() => setShowAttr((s) => !s), []);

  return (
    <>
      <div className={styles.meta}>
        <span className={styles.metaStrong}>{formatDuration(ecg.duration)}</span>
        <span>{Math.round(ecg.fs)} Hz</span>
        <span>
          {leadOk} of {leadTotal} leads recorded
        </span>
        {(gaps.notRecorded.length > 0 || gaps.flat.length > 0) && (
          <span className={styles.metaWarn}>
            {[
              gaps.notRecorded.length ? `${listNames(gaps.notRecorded)} not recorded` : "",
              gaps.flat.length ? `${listNames(gaps.flat)} flat` : "",
            ]
              .filter(Boolean)
              .join(" · ")}
          </span>
        )}
      </div>

      <Toolbar
        layout={layoutChoice}
        onLayout={changeLayout}
        speed={speed}
        onSpeed={changeSpeed}
        gain={gain}
        onGain={changeGain}
        tool={tool}
        onTool={onTool}
        zoomPct={zoomPct}
        onZoomIn={onZoomIn}
        onZoomOut={onZoomOut}
        onReset={resetView}
        hasAttributions={hasAttributions}
        showAttr={showAttr}
        onToggleAttr={onToggleAttr}
      />

      {layoutName === "single" && (
        <div className={styles.leadPicker} role="group" aria-label="Lead to show">
          {strips.map((s) => {
            const drawable = isDrawable(s.lead);
            return (
              <button
                key={s.label}
                type="button"
                className={styles.leadChip}
                aria-pressed={s.label === leadChoice}
                data-missing={drawable ? undefined : "true"}
                aria-label={drawable ? `Lead ${s.label}` : `Lead ${s.label}, not recorded`}
                onClick={() => changeLead(s.label)}
              >
                {s.label}
              </button>
            );
          })}
        </div>
      )}

      {layoutChoice === "3x4" && !can3x4 && (
        <p className={styles.note}>
          The 3 by 4 sheet needs at least one recorded standard lead, so every lead is shown full length instead.
        </p>
      )}
      {layoutName === "3x4" && extraLeads.length > 0 && (
        <p className={styles.note}>
          The 3 by 4 sheet shows the standard twelve. {listNames(extraLeads)} {extraLeads.length === 1 ? "is" : "are"} in
          the 12 by 1 and single-lead views.
        </p>
      )}
      {ecg.notes.map((n) => (
        <p key={n} className={styles.note}>
          {n}
        </p>
      ))}

      <div
        ref={frameRef}
        className={styles.frame}
        tabIndex={0}
        role="group"
        aria-roledescription="ECG paper"
        aria-label={`${title}, interactive paper`}
        aria-describedby={helpId}
        onKeyDown={onKeyDown}
        onBlur={() => {
          setKbCursor(null);
          setKbAnchor(null);
        }}
        style={width <= 0 ? { aspectRatio: `${paper.widthMm} / ${paper.heightMm}`, maxHeight: maxH } : undefined}
      >
        <canvas ref={baseRef} className={styles.canvas} role="img" aria-label={summary} />
        <canvas
          ref={overlayRef}
          className={styles.overlay}
          aria-hidden="true"
          data-tool={tool}
          style={{ touchAction: tool === "measure" || paperTallerThanView ? "none" : "pan-y" }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={(e) => endPointer(e, false)}
          onPointerCancel={(e) => endPointer(e, true)}
          onLostPointerCapture={(e) => {
            if (pointers.current.has(e.pointerId)) endPointer(e, true);
          }}
          onPointerLeave={(e) => {
            if (e.pointerType === "mouse" && !gesture.current) setHover(null);
          }}
        />
      </div>
      <p id={helpId} className={styles.srOnly}>
        Arrow keys move along the paper; Shift with an arrow moves a whole screen. Plus and minus zoom, 0 resets. M
        switches to calipers: the arrow keys then move a cursor and Enter sets each end of a measurement. Escape clears
        it.
      </p>
      <div className={styles.srOnly} aria-live="polite">
        {announce}
      </div>

      <div className={styles.readouts}>
        <div className={styles.readout} role="group" aria-label="Reading at the pointer">
          {reading ? (
            <>
              <span className={styles.readLead}>{reading.label}</span>
              <span className={styles.readValue}>{formatSeconds(reading.t)}</span>
              <span className={styles.readValue}>{reading.mv === null ? "no signal" : formatMv(reading.mv, true)}</span>
            </>
          ) : (
            <span className={styles.hint}>
              {tool === "measure" ? (
                "Drag across a trace to measure"
              ) : (
                <>
                  <span className={styles.fineOnly}>Point at a trace to read time and voltage</span>
                  <span className={styles.coarseOnly}>Tap a trace to read time and voltage</span>
                </>
              )}
            </span>
          )}
        </div>
        <div className={styles.readout} role="group" aria-label="Caliper measurement">
          {measure ? (
            <>
              <span className={styles.caliperMark} aria-hidden="true" />
              {measure.lead && <span className={styles.readLead}>{measure.lead}</span>}
              <span className={styles.readValue}>{formatMs(measure.dtMs)}</span>
              <span className={styles.readValue}>{formatBpm(measure.bpm)}</span>
              <span className={styles.readValue}>
                {"Δ"} {formatMv(measure.dMv, true)}
              </span>
              <button type="button" className={styles.clearBtn} onClick={clearMeasure}>
                Clear
              </button>
              {props.caliperRef && (
                <button type="button" className={styles.formula} aria-pressed={snapOn} onClick={() => setSnapOn((o) => !o)}
                  title="Caliper ends jump to our wave edges when they come close">
                  Snap to our edges: {snapOn ? "on" : "off"}
                </button>
              )}
              {measure.cmp && (
                <span className={styles.compare} data-testid="caliper-compare">
                  <span>{comparisonWords(measure.cmp)}</span>
                  {measure.cmp.iv === "qt" && props.caliperRef?.rrMs && (
                    <span className={styles.qtc}>
                      <span className={styles.readValue}>QTc {Math.round(qtc(measure.dtMs, props.caliperRef.rrMs, qtcF))} ms</span>
                      <span className={styles.formulas} role="radiogroup" aria-label="QTc formula">
                        {(Object.keys(QTC_NAME) as QtcFormula[]).map((f) => (
                          <button key={f} type="button" role="radio" aria-checked={f === qtcF} className={styles.formula} onClick={() => setQtcF(f)}>{QTC_NAME[f]}</button>
                        ))}
                      </span>
                      <span className={styles.hint}>with our RR of {Math.round(props.caliperRef.rrMs)} ms</span>
                    </span>
                  )}
                </span>
              )}
            </>
          ) : (
            <span className={styles.hint}>
              {tool === "measure" ? (
                "Calipers on · Esc clears"
              ) : (
                <>
                  <span className={styles.fineOnly}>Calipers: press M, or Shift and drag</span>
                  <span className={styles.coarseOnly}>Choose Calipers, then drag to measure</span>
                </>
              )}
            </span>
          )}
        </div>
        <div className={styles.readoutRange}>
          <span className={styles.readValue}>
            {canPanX || ecg.duration > 10
              ? `${tStart.toFixed(1)}–${tEnd.toFixed(1)} s of ${formatDuration(ecg.duration)}`
              : formatDuration(ecg.duration)}
          </span>
          <span className={`${styles.hintSmall} ${styles.fineOnly}`}>Ctrl + scroll to zoom</span>
          <span className={`${styles.hintSmall} ${styles.coarseOnly}`}>Pinch to zoom</span>
        </div>
      </div>

      {askPoint && props.onAsk && (
        <div className={styles.askBar} role="group" aria-label="Point and ask">
          <span className={styles.readLead}>{askPoint.lead}</span>
          <span className={styles.readValue}>{formatSeconds(askPoint.tMs / 1000)}</span>
          <button type="button" className={styles.askBtn} onClick={() => props.onAsk?.(askPoint)}>
            {props.askLabel ? props.askLabel(askPoint) : "Ask about this"}
          </button>
        </div>
      )}

      {hasAttributions && showAttr && (
        <AttributionLegend
          label={attributionLabel}
          hasSignal={attrNorm.hasSignal}
          ignored={attrNorm.ignored}
          leadCount={attrNorm.byLead.size}
        />
      )}
    </>
  );
}

// ── Toolbar ───────────────────────────────────────────────────────────────

interface ToolbarProps {
  layout: EcgLayout;
  onLayout: (l: EcgLayout) => void;
  speed: PaperSpeed;
  onSpeed: (s: PaperSpeed) => void;
  gain: Gain;
  onGain: (g: Gain) => void;
  tool: EcgTool;
  onTool: (t: EcgTool) => void;
  zoomPct: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onReset: () => void;
  hasAttributions: boolean;
  showAttr: boolean;
  onToggleAttr: () => void;
}

function Segmented<T extends string | number>({
  label,
  unit,
  value,
  options,
  onChange,
}: {
  label: string;
  unit?: string;
  value: T;
  options: { value: T; text: string; aria: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className={styles.group}>
      <span className={styles.groupLabel} aria-hidden="true">
        {label}
        {unit && <span className={styles.groupUnit}> {unit}</span>}
      </span>
      <div className={styles.segmented} role="group" aria-label={label}>
        {options.map((o) => (
          <button
            key={String(o.value)}
            type="button"
            className={styles.segment}
            aria-pressed={o.value === value}
            aria-label={o.aria}
            onClick={() => onChange(o.value)}
          >
            {o.text}
          </button>
        ))}
      </div>
    </div>
  );
}

const LAYOUT_OPTIONS: { value: EcgLayout; text: string; aria: string }[] = [
  { value: "3x4", text: "3×4", aria: "3×4 layout with rhythm strip" },
  { value: "12x1", text: "12×1", aria: "12×1 layout, every lead full length" },
  { value: "single", text: "1 lead", aria: "1 lead layout" },
];
const SPEED_OPTIONS = SPEEDS.map((s) => ({ value: s, text: `${s}`, aria: `${s} millimetres per second` }));
const GAIN_OPTIONS = GAINS.map((g) => ({ value: g, text: `${g}`, aria: `${g} millimetres per millivolt` }));
const TOOL_OPTIONS: { value: EcgTool; text: string; aria: string }[] = [
  { value: "pan", text: "Move", aria: "Move: drag to move the paper" },
  { value: "measure", text: "Calipers", aria: "Calipers: drag to measure" },
];

const Toolbar = memo(function Toolbar(p: ToolbarProps) {
  return (
    <div className={styles.toolbar}>
      <Segmented label="Layout" value={p.layout} onChange={p.onLayout} options={LAYOUT_OPTIONS} />
      <Segmented label="Speed" unit="mm/s" value={p.speed} onChange={p.onSpeed} options={SPEED_OPTIONS} />
      <Segmented label="Gain" unit="mm/mV" value={p.gain} onChange={p.onGain} options={GAIN_OPTIONS} />
      <Segmented label="Tool" value={p.tool} onChange={p.onTool} options={TOOL_OPTIONS} />
      {p.hasAttributions && (
        <div className={styles.group}>
          <span className={styles.groupLabel} aria-hidden="true">
            Overlay
          </span>
          <button type="button" className={styles.toggle} aria-pressed={p.showAttr} onClick={p.onToggleAttr}>
            <span className={styles.toggleTrack} aria-hidden="true">
              <span className={styles.toggleThumb} />
            </span>
            Highlight
          </button>
        </div>
      )}
      <div className={`${styles.group} ${styles.zoomGroup}`}>
        <span className={styles.groupLabel} aria-hidden="true">
          Zoom
        </span>
        <div className={styles.segmented} role="group" aria-label="Zoom">
          <button type="button" className={styles.segment} onClick={p.onZoomOut} aria-label="Zoom out">
            {"−"}
          </button>
          <button
            type="button"
            className={`${styles.segment} ${styles.zoomValue}`}
            onClick={p.onReset}
            aria-label={`Zoom ${p.zoomPct} percent. Reset view`}
            title="Reset view (0)"
          >
            {p.zoomPct}%
          </button>
          <button type="button" className={styles.segment} onClick={p.onZoomIn} aria-label="Zoom in">
            +
          </button>
        </div>
      </div>
    </div>
  );
});

function AttributionLegend({
  label,
  hasSignal,
  ignored,
  leadCount,
}: {
  label: string;
  hasSignal: boolean;
  ignored: { lead: string; reason: string }[];
  leadCount: number;
}) {
  return (
    <div className={styles.legend}>
      <span className={styles.legendTitle}>{label}</span>
      {hasSignal ? (
        <>
          <span className={styles.legendScale} aria-hidden="true">
            <span>low</span>
            <span className={styles.legendBar} />
            <span>high</span>
          </span>
          <span className={styles.legendNote}>
            Shaded behind {leadCount} lead{leadCount === 1 ? "" : "s"}, scaled to this record&rsquo;s strongest value
          </span>
        </>
      ) : (
        <span className={styles.legendNote}>No values above zero, so nothing is shaded.</span>
      )}
      {ignored.length > 0 && (
        <span className={styles.legendNote}>
          Not shown: {ignored.map((i) => `${i.lead || "unnamed"} (${i.reason})`).join(", ")}
        </span>
      )}
    </div>
  );
}

export default EcgViewer;

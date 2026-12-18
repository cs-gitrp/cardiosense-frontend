/** The home page's engine: one animation loop drives everything (the paper, the heart, the seams, the belt, the
 *  rail, the cursor and the opening film), reading layout that was measured once and writing only what changed.
 *  Everything is timed by the real recording's heartbeat (./beat.ts). */
import { clamp, decodeLead, lerp, makeClock, mod, sstep, type Beat, type Phase, type Recording } from "./beat";
import { createHeartGL, type HeartGL } from "./heartgl";

type Opts = { setTheme: (t: "light" | "dark") => void };
type Box = { x: number; y: number; w: number; h: number };

const PH: Record<"me" | "learner", Record<Phase, string>> = {
  me: {
    pr: "The top chambers squeeze (the small first bump), then a short pause while the signal waits in the middle of the heart",
    qrs: "The bottom chambers squeeze, the main pump (the tall spike)",
    stt: "The bottom chambers hold their squeeze, then relax and recharge (the wide bump)",
    rest: "The heart rests and refills before the next beat",
  },
  learner: {
    pr: "P wave: the atria depolarise, right then left. PR segment: the AV node holds the impulse",
    qrs: "QRS: the ventricles depolarise, septum first",
    stt: "ST segment: the ventricles stay depolarised. T wave: the ventricles repolarise",
    rest: "TP segment: electrical rest while the chambers fill",
  },
};
const PHT: Record<Phase, string> = { pr: "Atria squeeze, then a pause", qrs: "Ventricles fire", stt: "Squeeze, then recover", rest: "Rest and refill" };
const PART: Record<string, [string, string]> = {
  lv: ["Left ventricle", "The main pump. It sends blood to the whole body, squeezing just after the tall spike."],
  rv: ["Right ventricle", "It pumps blood to the lungs, in step with the left ventricle."],
  ra: ["Right atrium", "Home of the heart’s own pacemaker. Every normal beat starts here."],
  la: ["Left atrium", "It collects blood back from the lungs and tops up the left ventricle."],
  av: ["The middle of the heart", "The signal waits here for a moment: the flat part after the first bump."],
  ao: ["Aorta", "The big artery that carries each squeeze out to the body."],
  pa: ["Pulmonary artery", "It carries blood to the lungs to pick up oxygen."],
  svc: ["Vena cava", "It brings blood back from the body to the right atrium."],
};
const WORDS: [string, string][] = [["your watch.", "watch"], ["a hospital printout.", "print"], ["a photo of paper.", "photo"], ["a scan or a file.", "file"]];

/** Pen-drawn objects (1.6 px ink, the same pen as the trace). `s` scales the drawing into a 100-unit box. */
function objSVG(kind: string, opts: { inline?: boolean } = {}) {
  const ln = opts.inline ? 'fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"' : 'class="ln" pathLength="1"';
  const tr = (x: number, y: number, k: number, cls = "") => `<path ${opts.inline ? ln : `class="${cls || "ln"}" pathLength="1"`} d="M${x} ${y}h${6 * k}l${2 * k} ${-4 * k} ${2 * k} ${4 * k}h${2 * k}l${2.5 * k} ${-13 * k} ${3 * k} ${18 * k} ${2 * k} ${-5 * k}h${8 * k}"/>`;
  const vb = 'viewBox="0 0 100 100"';
  if (kind === "watch") return `<svg ${vb}><path ${ln} d="M36 4 L38 18 M64 4 L62 18 M36 96 L38 82 M64 96 L62 82"/>${opts.inline ? "" : '<rect class="fl" x="22" y="18" width="56" height="64" rx="16"/>'}<rect ${ln} x="22" y="18" width="56" height="64" rx="16"/><path ${ln} d="M78 40 h4 v12 h-4"/>${opts.inline ? "" : '<rect class="sc" x="29" y="25" width="42" height="50" rx="10"/>'}${tr(31, 54, 1, "tr2")}</svg>`;
  if (kind === "print") return `<svg ${vb}>${opts.inline ? "" : '<path class="fl" d="M18 8h46l18 18v66H18z"/>'}<path ${ln} d="M18 8h46l18 18v66H18z M64 8v18h18"/>${tr(24, 44, 1.1)}${tr(24, 68, 1.1)}</svg>`;
  if (kind === "photo") return `<svg ${vb}>${opts.inline ? "" : '<rect class="fl" x="26" y="4" width="48" height="92" rx="9"/>'}<rect ${ln} x="26" y="4" width="48" height="92" rx="9"/><path ${ln} d="M44 11h12"/><path ${opts.inline ? ln : 'class="red" pathLength="1"'} d="M33 26v-6h6 M67 26v-6h-6 M33 74v6h6 M67 74v6h-6"/>${tr(35, 54, .9)}</svg>`;
  return `<svg ${vb}>${opts.inline ? "" : '<path class="fl" d="M22 6h40l18 18v70H22z"/>'}<path ${ln} d="M22 6h40l18 18v70H22z M62 6v18h18"/>${tr(28, 48, 1)}<path ${ln} d="M30 72h40 M30 82h26"/></svg>`;
}

export function startHome(root: HTMLElement, opts: Opts): () => void {
  const $ = <T extends Element = HTMLElement>(s: string) => root.querySelector(s) as T;
  const $$ = <T extends Element = HTMLElement>(s: string) => Array.from(root.querySelectorAll(s)) as T[];
  const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const FINE = matchMedia("(hover: hover) and (pointer: fine)").matches;
  const html = document.documentElement;
  let alive = true, raf = 0;
  const offs: (() => void)[] = [];
  const on = <K extends keyof WindowEventMap>(t: Window | Element | Document, ev: K | string, f: (e: never) => void, o?: AddEventListenerOptions) => {
    t.addEventListener(ev, f as EventListener, o); offs.push(() => t.removeEventListener(ev, f as EventListener, o));
  };

  // ── theme: the app's own preference (cookie), shown as Paper / Night ──
  const VC: Record<string, string> = {};
  const css = (n: string) => VC[n] ?? (VC[n] = getComputedStyle(root).getPropertyValue(n).trim());
  const themeName = () => (html.getAttribute("data-theme") === "dark" ? "dark" : "light");
  const syncTheme = () => { for (const k in VC) delete VC[k]; $$("[data-theme-set]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.themeSet === themeName()))); dirty.all(); };
  $$("[data-theme-set]").forEach((b) => on(b, "click", () => { const t = b.dataset.themeSet as "light" | "dark"; html.setAttribute("data-theme", t); opts.setTheme(t); syncTheme(); }));
  const mo = new MutationObserver(syncTheme); mo.observe(html, { attributes: true, attributeFilter: ["data-theme"] }); offs.push(() => mo.disconnect());
  const rgb = (hex: string) => { const h = hex.replace("#", ""); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255); };

  // ── state ──
  let rec: Recording | null = null, clock: ReturnType<typeof makeClock> | null = null;
  let II: Float32Array = new Float32Array(0), LI: Float32Array = new Float32Array(0), BAD: Float32Array = new Float32Array(0);
  const S = { t: 2600, playing: !REDUCED, held: false, sel: 0, heldAt: 0, lens: "me" as "me" | "learner" | "clinician", vel: 0, snapTo: null as number | null };
  const sampleAt = (a: Float32Array, ms: number) => { if (!rec || !a.length) return 0; const T = clock!.T, p = (mod(ms, T) / 1000) * rec.fs, i = Math.floor(p), f = p - i; return lerp(a[i % a.length], a[(i + 1) % a.length], f); };
  const dirty = { strip: true, beat: true, belt: true, bad: true, seams: true, all() { this.strip = this.beat = this.belt = this.bad = this.seams = true; gridKey = ""; } };

  // ── layout, measured once ──
  const G = { ok: false, vh: 0, vw: 0, hs: 520, docH: 0, anchors: [] as (Box & { name: string; fixed: boolean; el: HTMLElement })[], strip: { x: 0, y: 0, w: 0, h: 0 } as Box, seams: [] as (Box & { el: HTMLElement })[], chs: [] as (Box & { id: string })[], belt: { x: 0, y: 0, w: 0, h: 0 } as Box, heroH: 0, foot: 0 };
  function measure() {
    const sy = scrollY, r = (el: Element): Box => { const q = el.getBoundingClientRect(); return { x: q.left, y: q.top + sy, w: q.width, h: q.height }; };
    G.vh = innerHeight; G.vw = innerWidth; G.hs = $(".heartw").offsetWidth || 520;
    G.anchors = $$("[data-anchor]").map((a) => { const fixed = a.hasAttribute("data-fixed"); const q = a.getBoundingClientRect(); return { name: a.dataset.anchor!, fixed, el: a, x: q.left, y: fixed ? q.top : q.top + sy, w: q.width, h: q.height }; });
    G.strip = r($("[data-strip]")); G.belt = r($("#ch-read")); G.heroH = $(".hero").offsetHeight;
    G.seams = $$("[data-seam]").map((el) => ({ el, ...r(el) })); G.chs = $$("[data-ch]").map((el) => ({ id: el.id, ...r(el) }));
    G.docH = document.documentElement.scrollHeight; G.ok = true; sizeCanvases(); dirty.all(); buildSeams();
  }

  // ── the paper strip under the pen ──
  const strip = $("[data-strip]"), scv = $<HTMLCanvasElement>("[data-scv]"), sctx = scv.getContext("2d")!;
  let SW = 0, SH = 0, DPR = 1, PXMM = 4;
  const pxPerMs = () => (PXMM * 25) / 1000, pxPerMv = () => PXMM * 10, penX = () => Math.round(SW * (SW < 760 ? 0.66 : 0.7));
  let gridPat: CanvasPattern | null = null, gridKey = "";
  function sizeCanvases() {
    DPR = Math.min(2, devicePixelRatio || 1); SW = strip.clientWidth; SH = strip.clientHeight; PXMM = SW < 760 ? 3 : 4;
    scv.width = Math.round(SW * DPR); scv.height = Math.round(SH * DPR);
    for (const c of $$<HTMLCanvasElement>("[data-ocv],[data-beatcv],[data-badcv]")) { c.width = Math.round(c.clientWidth * DPR); c.height = Math.round(c.clientHeight * DPR); }
  }
  function grid(c: CanvasRenderingContext2D, w: number, h: number, off: number, pxmm: number) {
    const key = themeName() + pxmm.toFixed(2) + DPR;
    if (c === sctx && key === gridKey && gridPat) { gridPat.setTransform(new DOMMatrix().translate(-mod(off, pxmm * 5), 0).scale(1 / DPR)); c.fillStyle = gridPat; c.fillRect(0, 0, w, h); return; }
    if (c === sctx) {
      gridKey = key; const t = Math.round(pxmm * 5 * DPR), tc = document.createElement("canvas"); tc.width = tc.height = t; const g = tc.getContext("2d")!;
      g.strokeStyle = css("--gmin"); g.lineWidth = 1; g.beginPath(); for (let i = 1; i < 5; i++) { const q = Math.round(i * pxmm * DPR) + 0.5; g.moveTo(q, 0); g.lineTo(q, t); g.moveTo(0, q); g.lineTo(t, q); } g.stroke();
      g.strokeStyle = css("--gmaj"); g.beginPath(); g.moveTo(0.5, 0); g.lineTo(0.5, t); g.moveTo(0, 0.5); g.lineTo(t, 0.5); g.stroke();
      gridPat = c.createPattern(tc, "repeat"); return grid(c, w, h, off, pxmm);
    }
    c.lineWidth = 1; const o = mod(off, pxmm * 5);
    c.strokeStyle = css("--gmin"); c.beginPath(); for (let x = -o; x < w; x += pxmm) { c.moveTo(Math.round(x) + 0.5, 0); c.lineTo(Math.round(x) + 0.5, h); } for (let y = 0; y < h; y += pxmm) { c.moveTo(0, Math.round(y) + 0.5); c.lineTo(w, Math.round(y) + 0.5); } c.stroke();
    c.strokeStyle = css("--gmaj"); c.beginPath(); for (let x = -o; x < w; x += pxmm * 5) { c.moveTo(Math.round(x) + 0.5, 0); c.lineTo(Math.round(x) + 0.5, h); } for (let y = 0; y < h; y += pxmm * 5) { c.moveTo(0, Math.round(y) + 0.5); c.lineTo(w, Math.round(y) + 0.5); } c.stroke();
  }
  function trace(c: CanvasRenderingContext2D, arr: Float32Array, t0: number, t1: number, X: (t: number) => number, Y: (v: number) => number) {
    const bw = Math.max(2, (t1 - t0) / Math.max(1, X(t1) - X(t0))), step = 1000 / rec!.fs; let first = true;
    c.beginPath();
    for (let tb = Math.floor(t0 / bw) * bw; tb < t1; tb += bw) {
      let lo = Infinity, hi = -Infinity;
      for (let tt = Math.max(tb, t0); tt < Math.min(tb + bw, t1); tt += step) { const v = sampleAt(arr, tt); if (v < lo) lo = v; if (v > hi) hi = v; }
      if (lo === Infinity) continue;
      const x = X(tb); if (first) { c.moveTo(x, Y(lo)); first = false; }
      c.lineTo(x, Y(lo)); if (hi - lo > 0.004) c.lineTo(x + 0.5, Y(hi));
    }
    c.lineTo(X(t1), Y(sampleAt(arr, t1))); c.stroke();
  }
  function drawStrip() {
    if (!rec) return;
    const c = sctx, w = SW, h = SH, px = penX(), k = pxPerMs(), mv = pxPerMv(), base = h * 0.6, B = clock!.B, M = rec.m;
    c.setTransform(DPR, 0, 0, DPR, 0, 0); c.clearRect(0, 0, w, h); grid(c, w, h, S.t * k, PXMM);
    c.fillStyle = css("--bg"); c.globalAlpha = 0.6; c.fillRect(px + 5, 0, w - px, h); c.globalAlpha = 1;
    const X = (ms: number) => px + (ms - S.t) * k;
    if (S.held) {
      const r = S.sel, bands: [number, number, string][] = [[B.p_on, B.qrs_on, "--band2"], [B.qrs_on, B.qrs_off, "--band"], [B.qrs_off, B.t_off, "--band2"]];
      for (const [a, b, col] of bands) { c.fillStyle = css(col); c.fillRect(X(r + a), 0, X(r + b) - X(r + a), h - 28); }
    }
    // the 10 s recording loops, and the paper says so
    if (!S.held || w >= 760) for (let s = Math.ceil((S.t - px / k) / clock!.T) * clock!.T; s <= S.t; s += clock!.T) {
      const x = X(s); c.strokeStyle = css("--ink3"); c.setLineDash([2, 4]); c.beginPath(); c.moveTo(x, 26); c.lineTo(x, h - 30); c.stroke(); c.setLineDash([]);
      c.fillStyle = css("--ink3"); c.font = `400 12px ${css("--hm")}`; c.textAlign = "left"; c.fillText("10 s recording, playing again", x + 6, 18);
    }
    c.strokeStyle = css("--trace"); c.lineWidth = 1.6; c.lineJoin = "round";
    trace(c, II, S.t - px / k, S.t, X, (v) => base - v * mv);
    const py = base - sampleAt(II, S.t) * mv;
    c.strokeStyle = css("--pen"); c.lineWidth = 1.6; c.beginPath(); c.moveTo(px, 0); c.lineTo(px, py - 6); c.stroke();
    c.fillStyle = css("--flesh"); c.beginPath(); c.arc(px, py, 4.5, 0, 7); c.fill();
  }
  // drag the paper: 1:1 under the finger, a fling carries on, and it settles on the nearest beat
  let drag: { x: number; t: number; lx: number; lt: number; v: number } | null = null;
  on(strip, "pointerdown", (e: PointerEvent) => { if ((e.target as Element).closest("button")) return; strip.setPointerCapture(e.pointerId); drag = { x: e.clientX, t: S.t, lx: e.clientX, lt: performance.now(), v: 0 }; S.playing = false; S.snapTo = null; strip.classList.add("dragging"); });
  on(strip, "pointermove", (e: PointerEvent) => { if (!drag) return; const now = performance.now(), dx = e.clientX - drag.lx; drag.v = lerp(drag.v, -dx / pxPerMs() / Math.max(1, now - drag.lt), 0.5); drag.lx = e.clientX; drag.lt = now; S.t = drag.t - (e.clientX - drag.x) / pxPerMs(); S.held = false; });
  const endDrag = () => { if (!drag) return; selectNear(S.t + drag.v * 260); drag = null; strip.classList.remove("dragging"); };
  on(strip, "pointerup", endDrag); on(strip, "pointercancel", endDrag);
  on(scv, "keydown", (e: KeyboardEvent) => {
    if (!clock) return;
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); selectNear((S.held ? S.sel : S.t) + (e.key === "ArrowRight" ? 1 : -1) * rec!.m.rr * 0.9); }
    if (e.key === " " || e.key === "Enter") { e.preventDefault(); if (S.held) resume(); else selectNear(S.t); }
  });
  function selectNear(t: number) {
    if (!clock) return; const best = clock.nearestR(t);
    S.snapTo = best; S.sel = best; S.held = true; S.heldAt = performance.now(); S.playing = false;
    $("[data-play]").hidden = false; strip.classList.add("held"); $("[data-hint]").textContent = "Held on one beat: its measured parts are shaded";
    const M = rec!.m, lg = $("[data-legend]"); lg.hidden = false;
    lg.innerHTML = `<dt>PR</dt><dd>${M.pr} ± ${M.unc.pr} ms</dd><dt>QRS</dt><dd>${M.qrs} ± ${M.unc.qrs} ms</dd><dt>QT</dt><dd>${M.qt} ± ${M.unc.qt} ms</dd>`;
    const idx = clock.beatAt(best).beatIdx + 1; scv.setAttribute("aria-valuenow", String(idx)); scv.setAttribute("aria-valuetext", `Beat ${idx} of ${clock.R.length}`);
    renderSteps(); dirty.beat = true;
  }
  function resume() { strip.classList.remove("held"); $("[data-legend]").hidden = true; S.held = false; S.playing = true; S.snapTo = null; $("[data-play]").hidden = true; $("[data-hint]").textContent = "Drag the paper to stop on a beat"; renderSteps(); }
  on($("[data-play]"), "click", resume);
  /** The moment the heart shows: live time, or while a beat is held, that beat replayed four times slower. */
  const heartTime = () => (S.held ? S.sel - 300 + mod(((performance.now() - S.heldAt) * 0.25), 1000) : S.t);

  // ── the heart: WebGL, or a poster that still beats ──
  const hw = $(".heartw"), hcv = $<HTMLCanvasElement>("[data-hcv]"), poster = $<HTMLImageElement>("[data-hposter]");
  const H = { gl: null as HeartGL | null, scale: Math.min(1.5, devicePixelRatio || 1), slow: 0, frames: 0, acc: 0, yaw: 0, yawV: 0, tilt: 0.08, sq: 1, sqV: 0, touch: null as number[] | null, touchK: 0, wob: 0, region: "" as string, regionUntil: 0, drag: null as null | { x: number; y: number; yaw: number; tilt: number; moved: boolean; lx: number; lt: number; v: number }, lastTouch: 0, mode: "none" as "gl" | "poster" | "none" };
  const P = { x: 0, y: 0, s: 1, vx: 0, vy: 0, vs: 0, init: false, anchor: "", fly: 0, tf: "", visible: true };
  async function initHeart(mesh: Parameters<typeof createHeartGL>[1]) {
    try { H.gl = createHeartGL(hcv, mesh, () => usePoster()); } catch (e) { console.warn("heart: WebGL failed, showing the poster", e); H.gl = null; }
    if (!H.gl) return usePoster();
    H.mode = "gl"; H.gl.resize(G.hs, H.scale);
  }
  function usePoster() { H.mode = "poster"; hcv.hidden = true; poster.hidden = false; }
  on(hw, "pointerdown", (e: PointerEvent) => { hw.setPointerCapture(e.pointerId); H.drag = { x: e.clientX, y: e.clientY, yaw: H.yaw, tilt: H.tilt, moved: false, lx: e.clientX, lt: performance.now(), v: 0 }; });
  on(hw, "pointermove", (e: PointerEvent) => {
    const d = H.drag; if (!d) return; const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (Math.hypot(dx, dy) > 6) d.moved = true;
    if (d.moved && H.mode === "gl") { const now = performance.now(); d.v = (e.clientX - d.lx) / Math.max(1, now - d.lt); d.lx = e.clientX; d.lt = now; H.yaw = d.yaw + dx * 0.008; H.tilt = clamp(d.tilt + dy * 0.004, -0.5, 0.6); H.lastTouch = now; }
  });
  on(hw, "pointerup", (e: PointerEvent) => {
    const d = H.drag; H.drag = null; if (!d) return;
    if (d.moved) { H.yawV = clamp(d.v * 8, -6, 6); return; }
    const r = hw.getBoundingClientRect(), fx = (e.clientX - r.left) / r.width, fy = (e.clientY - r.top) / r.height;
    const hit = H.gl ? H.gl.pick(fx, fy, H.yaw, H.tilt) : null;
    if (H.mode === "gl" && !hit) return;
    H.sqV -= 2.8; H.wob = 1; H.lastTouch = performance.now();
    if (hit) { H.touch = hit.point; H.touchK = 1; H.region = hit.region; H.regionUntil = performance.now() + 6000; showPart(hit.region); }
    if (!REDUCED) { const rp = document.createElement("i"); rp.className = "ripple"; rp.style.left = `${fx * 100}%`; rp.style.top = `${fy * 100}%`; hw.appendChild(rp); rp.animate([{ transform: "translate(-50%,-50%) scale(.2)", opacity: 0.9 }, { transform: "translate(-50%,-50%) scale(1.4)", opacity: 0 }], { duration: 700, easing: "cubic-bezier(.23,1,.32,1)" }).onfinish = () => rp.remove(); }
  });
  on(hw, "pointercancel", () => { H.drag = null; });
  function showPart(g: string) { const [t, d] = PART[g]; const p = $("[data-partread]"); p.innerHTML = `<h3>${t}</h3><p>${d}</p>`; }
  function drawHeart(b: Beat, dt: number) {
    // springs: a squish when touched, momentum after a drag, then home to facing you
    const sp = (x: number, v: number, target: number, k: number, c: number) => { const a = -k * (x - target) - c * v; v += a * dt; return [x + v * dt, v]; };
    [H.sq, H.sqV] = sp(H.sq, H.sqV, 1, 260, 11);
    if (!H.drag) {
      H.yaw += H.yawV * dt; H.yawV *= Math.exp(-dt * 2.2);
      if (performance.now() - H.lastTouch > 2500) { const home = Math.round(H.yaw / (2 * Math.PI)) * 2 * Math.PI + (REDUCED ? 0 : Math.sin(performance.now() / 2600) * 0.16); H.yaw = lerp(H.yaw, home, 1 - Math.exp(-dt * 1.8)); H.tilt = lerp(H.tilt, 0.08, 1 - Math.exp(-dt * 1.8)); }
    }
    H.touchK *= Math.exp(-dt * 3); H.wob *= Math.exp(-dt * 4);
    if (H.mode === "gl" && H.gl) {
      H.gl.draw(b, { yaw: H.yaw, tilt: H.tilt, sx: 1 / Math.sqrt(H.sq), sy: H.sq, touch: H.touch, touchK: H.touchK, wob: H.wob, glow: rgb(css("--glow")), sheen: themeName() === "dark" ? [1, 0.62, 0.5] : [1, 0.82, 0.74] });
    } else if (H.mode === "poster") {
      poster.style.transform = `scale(${(1 - 0.035 * b.vent) / Math.sqrt(H.sq)}, ${(1 - 0.035 * b.vent) * H.sq})`;
    }
    $("[data-hshadow]").style.transform = `scaleX(${(1 - 0.06 * b.vent + 0.08 * (1 - H.sq)).toFixed(3)})`;
  }
  /** Keep the heart smooth on slow graphics: if frames run long while it is on screen, draw it at lower resolution. */
  function adapt(dt: number) {
    if (H.mode !== "gl" || !H.gl) return;
    H.frames++; H.acc += dt;
    if (H.frames >= 90) { const avg = (H.acc / H.frames) * 1000; H.frames = 0; H.acc = 0; if (avg > 21 && H.scale > 0.62) { H.scale = Math.max(0.6, H.scale * 0.8); H.gl.resize(G.hs, H.scale); } }
  }
  // the heart travels: it follows whichever anchor is most on screen
  function placeHeart(dt: number) {
    const sy = scrollY, vh = G.vh; let best = G.anchors[0], bv = -1;
    const footShown = (G.docH - vh - sy) < vh * 0.6;
    for (const a of G.anchors) {
      if (a.fixed && !footShown) continue;
      const top = a.fixed ? a.y : a.y - sy, vis = Math.max(0, Math.min(top + a.h, vh) - Math.max(top, 0)) / Math.max(1, a.h);
      if (vis > bv + 0.05) { bv = vis; best = a; }
    }
    if (!best) return "";
    const tx = best.x, ty = best.fixed ? best.y : best.y - sy, ts = best.w / G.hs;
    if (!P.init || REDUCED) { P.x = tx; P.y = ty; P.s = ts; P.init = true; P.anchor = best.name; }
    else {
      if (P.anchor !== best.name) { P.anchor = best.name; P.fly = 1; }
      if (P.fly) { for (const [key, tgt, vk] of [["x", tx, "vx"], ["y", ty, "vy"], ["s", ts, "vs"]] as const) { const a = -110 * (P[key] - tgt) - 21 * P[vk]; P[vk] += a * dt; P[key] += P[vk] * dt; } P.fly = Math.abs(P.x - tx) + Math.abs(P.y - ty) > 1 ? 1 : 0; }
      else { P.x = tx; P.y = ty; P.s = ts; P.vx = P.vy = P.vs = 0; }
    }
    const tf = `translate3d(${P.x.toFixed(1)}px,${P.y.toFixed(1)}px,0) scale(${P.s.toFixed(4)})`;
    if (tf !== P.tf) { P.tf = tf; hw.style.transform = tf; }
    P.visible = P.y + G.hs * P.s > -20 && P.y < vh + 20;
    return best.name;
  }
  // the lead wire: from the heart to the pen; a pulse runs down it just before each spike
  const wirep = $("[data-wirep]"), wired = $("[data-wired]"); let wireD = "", wireOn = true;
  function drawWire(b: Beat, where: string) {
    const st = G.strip.y - scrollY;
    if (where !== "hero" || G.vw < 860 || st > G.vh || P.y + G.hs * P.s < 0 || P.fly) { if (wireOn) { wirep.setAttribute("d", ""); wired.setAttribute("opacity", "0"); wireOn = false; wireD = ""; } return; }
    wireOn = true;
    const hs = G.hs * P.s, x0 = P.x + hs * 0.6, y0 = P.y + hs * 0.8, x1 = G.strip.x + penX(), y1 = st + 1, mx = (x0 + x1) / 2, my = Math.max(y0, y1) + 50;
    const d = `M${x0.toFixed(1)},${y0.toFixed(1)} Q${mx.toFixed(1)},${my.toFixed(1)} ${x1.toFixed(1)},${y1.toFixed(1)}`;
    if (d !== wireD) { wireD = d; wirep.setAttribute("d", d); }
    const u = clamp((b.d2 - (clock!.B.qrs_on - 90)) / 90, 0, 1);
    if (u > 0 && u < 1 && S.playing) { const q = (a: number, m: number, c: number) => (1 - u) ** 2 * a + 2 * (1 - u) * u * m + u * u * c; wired.setAttribute("cx", q(x0, mx, x1).toFixed(1)); wired.setAttribute("cy", q(y0, my, y1).toFixed(1)); wired.setAttribute("opacity", "1"); }
    else wired.setAttribute("opacity", "0");
  }

  // ── words that move with the beat ──
  const ph = $("[data-ph]"), ms = $("[data-ms]"), tx = $("[data-tx]"); let lastKey = "", msAt = 0;
  function readout(b: Beat) {
    if (H.region && performance.now() < H.regionUntil) { if (lastKey !== "part" + H.region) { const [t, d] = PART[H.region]; ph.textContent = t; ms.textContent = "the part you touched"; tx.textContent = d; lastKey = "part" + H.region; } return; }
    H.region = "";
    if (b.key !== lastKey) { lastKey = b.key; ph.textContent = PHT[b.key]; tx.textContent = PH.me[b.key]; }
    const now = performance.now(); if (now - msAt > 160) { msAt = now; const s = S.held ? "one beat, replayed 4× slower" : `${Math.round(b.d1 / 10) * 10} ms after the spike`; if (s !== ms.textContent) ms.textContent = s; }
  }
  // the living headline: what you can bring, rolling over on a heartbeat
  const rollIn = $("[data-rollin]"); let wordI = 0, nextWordBeat = 0;
  const setWord = (i: number) => { const [w, k] = WORDS[i]; rollIn.innerHTML = `${objSVG(k, { inline: true })}<span>${w}</span>`; };
  setWord(0);
  function rollWord() {
    if (REDUCED) { wordI = (wordI + 1) % WORDS.length; setWord(wordI); return; }
    const out = rollIn.animate([{ transform: "translateY(0)" }, { transform: "translateY(-105%)" }], { duration: 260, easing: "cubic-bezier(.5,0,.75,0)", fill: "forwards" });
    out.onfinish = () => { wordI = (wordI + 1) % WORDS.length; setWord(wordI); rollIn.animate([{ transform: "translateY(105%)" }, { transform: "translateY(0)" }], { duration: 620, easing: "cubic-bezier(.23,1,.32,1)", fill: "forwards" }); };
  }
  function onBeat(n: number) {
    if (n >= nextWordBeat && !S.held) { nextWordBeat = n + 3; rollWord(); }
    if (REDUCED) return;
    for (const el of [$("[data-markdot]"), $("[data-pacedot]")]) el.animate([{ transform: "scale(1)" }, { transform: "scale(1.5)" }, { transform: "scale(1)" }], { duration: 380, easing: "cubic-bezier(.2,.8,.2,1)" });
  }

  // ── seams: the pen writes the way into each chapter ──
  const seamState: { len: number; p: number; path: SVGPathElement; dot: SVGCircleElement; tag: HTMLElement }[] = [];
  function buildSeams() {
    if (!rec) return; seamState.length = 0;
    G.seams.forEach((s, i) => {
      const path = s.el.querySelector("path")!, dot = s.el.querySelector("circle")!, tag = s.el.querySelector(".tag") as HTMLElement;
      const w = s.w, k = 0.1, mv = 40, base = 104, t0 = 1500 + i * 1700;  // true scale: 25 mm/s, 10 mm/mV at 4 px/mm
      let d = ""; for (let x = 0; x <= w; x += 2) { const v = sampleAt(II, t0 + x / k); d += `${x ? "L" : "M"}${x},${(base - v * mv).toFixed(1)}`; }
      path.setAttribute("d", d); path.setAttribute("pathLength", "1"); path.style.strokeDasharray = "1"; path.style.strokeDashoffset = "1";
      seamState.push({ len: path.getTotalLength(), p: -1, path, dot, tag });
    });
  }
  function updateSeams() {
    const sy = scrollY;
    G.seams.forEach((s, i) => {
      const st = seamState[i]; if (!st) return;
      const top = s.y - sy; if (top > G.vh + 40 || top + s.h < -40) return;
      const p = REDUCED ? 1 : Math.round(clamp((G.vh - top) / (G.vh * 0.75), 0, 1) * 400) / 400;
      if (p === st.p) return; st.p = p;
      st.path.style.strokeDashoffset = String(1 - p);
      const pt = st.path.getPointAtLength(p * st.len);
      st.dot.setAttribute("cx", pt.x.toFixed(1)); st.dot.setAttribute("cy", pt.y.toFixed(1)); st.dot.style.opacity = p > 0.001 && p < 0.999 ? "1" : "0";
      st.tag.style.transform = `translateX(${clamp(pt.x - 10, 16, s.w - 240).toFixed(1)}px)`;
    });
  }

  // ── chapter 1: a belt of recordings passes under the pen ──
  const desk = $("[data-desk]"), reader = $("[data-reader]"), items = $$("[data-inputs] li"), ocv = $<HTMLCanvasElement>("[data-ocv]");
  const objs = ["watch", "print", "photo", "file"].map((k, i) => { const d = document.createElement("div"); d.className = "obj"; d.style.left = `${14 + i * 24}%`; d.innerHTML = objSVG(k) + `<span class="nm">${["watch strip", "printout", "phone photo", "scan or file"][i]}</span>`; desk.appendChild(d); return d; });
  let beltS = -1, beltActive = -1;
  function updateBelt() {
    const top = G.belt.y - scrollY; if (top + G.belt.h < 0 || top > G.vh) return;
    const p = clamp(-top / Math.max(1, G.belt.h - G.vh), 0, 1), v = p * 3.3 - 0.15, i0 = clamp(Math.floor(v), 0, 3);
    const s = REDUCED ? Math.round(clamp(v, 0, 3)) : clamp(i0 + sstep(0.25, 0.75, v - i0), 0, 3);
    if (Math.abs(s - beltS) < 0.0005 && !dirty.belt) return; beltS = s; dirty.belt = false;
    const dw = desk.clientWidth; reader.style.transform = `translateX(${((0.14 + s * 0.24) * dw).toFixed(1)}px)`;
    objs.forEach((o, i) => {
      const drawn = clamp((s - i) * 1.4 + 1, 0, 1), near = Math.max(0, 1 - Math.abs(s - i));
      o.querySelectorAll<SVGElement>(".ln,.red,.tr2").forEach((pth) => { pth.style.strokeDasharray = "1"; pth.style.strokeDashoffset = String(1 - drawn); });
      o.querySelectorAll<SVGElement>(".fl,.sc").forEach((f) => { f.style.opacity = String(drawn); });
      o.style.opacity = String(0.35 + 0.65 * Math.max(near, drawn >= 1 ? 0.35 : 0));
      o.style.transform = `translateX(-50%) translateY(${(-10 * near).toFixed(1)}px)`;
    });
    const a = Math.round(s); if (a !== beltActive) { beltActive = a; items.forEach((li, i) => li.classList.toggle("on", i === a)); }
    // the same real line comes out, a little more of it for each thing read
    const c = ocv.getContext("2d")!, w = ocv.clientWidth, h = ocv.clientHeight; c.setTransform(DPR, 0, 0, DPR, 0, 0); c.clearRect(0, 0, w, h);
    const k = w / clock!.T, end = clock!.T * clamp((s + 1) / 4, 0, 1); grid(c, w, h, 0, k * 40);
    c.strokeStyle = css("--trace"); c.lineWidth = 1.5; trace(c, II, 0, end, (t) => t * k, (vv) => h * 0.64 - vv * k * 400);
    c.fillStyle = css("--flesh"); c.beginPath(); c.arc(end * k, h * 0.64 - sampleAt(II, end) * k * 400, 4, 0, 7); c.fill();
  }

  // ── chapter 2: one beat, three depths of detail ──
  const bcv = $<HTMLCanvasElement>("[data-beatcv]"), steps = $("[data-steps]"); let stepKey = "";
  function renderSteps() {
    if (!rec || !clock) return; const L = S.lens, M = rec.m, B = clock.B, sel = S.held ? S.sel : clock.R[2], idx = clock.beatAt(sel).beatIdx + 1;
    const rows: [string, string, string, Phase][] = L === "clinician"
      ? [["PR", `${M.pr} ± ${M.unc.pr} ms`, `P onset ${B.p_on} ms to QRS onset ${B.qrs_on} ms, from R`, "pr"], ["QRS", `${M.qrs} ± ${M.unc.qrs} ms`, `axis ${M.axis}°`, "qrs"], ["QT", `${M.qt} ± ${M.unc.qt} ms`, `QTc (Fridericia) ${M.qtcf} ms · RR ${M.rr} ms`, "stt"]]
      : [["P", "and PR", PH[L === "learner" ? "learner" : "me"].pr, "pr"], ["QRS", "", PH[L === "learner" ? "learner" : "me"].qrs, "qrs"], ["T", "ST–T", PH[L === "learner" ? "learner" : "me"].stt, "stt"]];
    steps.innerHTML = rows.map(([a, b, c, k]) => `<li data-k="${k}"><span class="t">${a}<small>${b}</small></span><p${L === "clinician" ? ' class="mono" style="font-size:14px"' : ""}>${c}</p></li>`).join("")
      + `<li class="note">Beat ${idx} of ${clock.R.length}${S.held ? ", held" : ""}. Its parts come from the typical beat (median of ${clock.R.length}), placed on this beat at its R peak.</li>`;
    stepKey = "";
  }
  $$("[data-lens]").forEach((b) => on(b, "click", () => { S.lens = b.dataset.lens as typeof S.lens; $$("[data-lens]").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); renderSteps(); }));
  on(bcv, "click", () => { if (!clock) return; selectNear((S.held ? S.sel : clock.R[2] + Math.floor(S.t / clock.T) * clock.T) + rec!.m.rr * (S.held ? 1 : 0)); });
  function drawBeat(ht: number) {
    if (!rec || !clock) return;
    const c = bcv.getContext("2d")!, w = bcv.clientWidth, h = bcv.clientHeight; if (!w) return;
    c.setTransform(DPR, 0, 0, DPR, 0, 0); c.clearRect(0, 0, w, h);
    const B = clock.B, r = S.held ? S.sel : clock.nearestR(ht), a = r + B.p_on - 110, b2 = r + B.t_off + 130, k = w / (b2 - a), X = (t: number) => (t - a) * k, base = h * 0.7;
    grid(c, w, h, 0, k * 40);
    for (const [s0, e0, col] of [[B.p_on, B.qrs_on, "--band2"], [B.qrs_on, B.qrs_off, "--band"], [B.qrs_off, B.t_off, "--band2"]] as const) { c.fillStyle = css(col); c.fillRect(X(r + s0), 0, X(r + e0) - X(r + s0), h); }
    c.strokeStyle = css("--trace"); c.lineWidth = 2; trace(c, II, a, b2, X, (v) => base - v * k * 400);   // 25:10 kept: 1 mV = 400 ms wide
    const m = clamp(ht, a, b2), mx = X(m); c.strokeStyle = css("--flesh"); c.lineWidth = 1.5; c.beginPath(); c.moveTo(mx, 0); c.lineTo(mx, h); c.stroke();
    c.fillStyle = css("--flesh"); c.beginPath(); c.arc(mx, base - sampleAt(II, m) * k * 400, 4, 0, 7); c.fill();
  }

  // ── chapter 3: the real calls, and the real refusal ──
  function renderAnswers() {
    if (!rec) return; const C = rec.calls;
    const col = (cls: string, name: string, list: typeof C.likely, note: string) => `<div class="ans rv"><div class="big">${list.length}</div><div class="mk ${cls}"><i></i>${name}</div><p>${note}</p><div class="tray">${list.map((x) => `<button class="fd ${cls}" data-n="${x.name}" data-p="${x.p}" aria-label="${x.name}: ${name.toLowerCase()}, ${x.p}"></button>`).join("")}</div><ul class="ex">${list.slice(0, 2).map((x) => `<li><span>${x.name}</span><span>${x.p}</span></li>`).join("")}</ul></div>`;
    $("[data-answers]").innerHTML = col("l", "Likely", C.likely, "Seen in this recording. Here: a normal rhythm and a normal ECG, which describe this one recording only.")
      + col("c", "Can’t tell", C.cant, "Not enough evidence either way, so the reader says it doesn’t know rather than guessing.")
      + col("u", "Unlikely", C.unlikely, "Checked and not seen. Each still has its own probability, shown when you open the reading.");
    $("[data-badwhy]").innerHTML = ["Noisy in all 12 leads: usually movement, shivering or electrical interference.", "Lie still and relaxed, arms by your sides.", "Keep warm, so muscles don’t shiver."].map((s) => `<li>${s}</li>`).join("");
    const box = $("[data-answers]"), tip = document.createElement("div"); tip.className = "tip"; box.style.position = "relative"; box.appendChild(tip);
    const show = (d: HTMLElement) => { const r = d.getBoundingClientRect(), b = box.getBoundingClientRect(); tip.textContent = `${d.dataset.n} · ${d.dataset.p}`; tip.style.left = `${r.left - b.left + r.width / 2}px`; tip.style.top = `${r.top - b.top}px`; tip.classList.add("on"); box.querySelectorAll(".fd.on").forEach((x) => x.classList.remove("on")); d.classList.add("on"); };
    const hide = () => { tip.classList.remove("on"); box.querySelectorAll(".fd.on").forEach((x) => x.classList.remove("on")); };
    on(box, "pointerover", (e: PointerEvent) => { const t = e.target as HTMLElement; if (t.classList.contains("fd")) show(t); });
    on(box, "pointerout", (e: PointerEvent) => { if ((e.target as HTMLElement).classList.contains("fd")) hide(); });
    on(box, "focusin", (e: FocusEvent) => { const t = e.target as HTMLElement; if (t.classList.contains("fd")) show(t); });
    on(box, "focusout", hide);
  }
  function sortDots() {
    if (REDUCED) return; const box = $("[data-answers]"), br = box.getBoundingClientRect(), px = br.left + br.width * 0.5, py = br.top - 40;
    const cnt: Record<string, number> = {};
    box.querySelectorAll<HTMLElement>(".fd").forEach((d, i) => {
      const r = d.getBoundingClientRect(), cls = d.classList[1], j = (cnt[cls] = (cnt[cls] ?? -1) + 1), tray = { l: 0, c: 1, u: 2 }[cls as "l"] ?? 0;
      const jx = (((Math.sin(i * 12.9898) * 43758.5) % 1) - 0.5) * 120, jy = (((Math.cos(i * 78.233) * 1234.5) % 1) - 0.5) * 40;
      d.animate([{ transform: `translate(${px + jx - r.left}px,${py + jy - r.top}px) scale(.6)`, opacity: 0 }, { opacity: 1, offset: 0.12 }, { transform: "none", opacity: 1 }], { duration: 1050 + tray * 80, delay: 200 + tray * 240 + Math.min(j, 30) * 15, easing: css("--spring") || "ease-out", fill: "backwards" });
    });
  }
  function drawBad() {
    if (!rec) return; const cv = $<HTMLCanvasElement>("[data-badcv]"), c = cv.getContext("2d")!, w = cv.clientWidth, h = cv.clientHeight; if (!w) return;
    c.setTransform(DPR, 0, 0, DPR, 0, 0); c.clearRect(0, 0, w, h); const k = w / 4000; grid(c, w, h, 0, k * 40);
    c.strokeStyle = css("--ink3"); c.lineWidth = 1; trace(c, BAD, 1000, 5000, (t) => (t - 1000) * k, (v) => h / 2 - v * k * 400);
  }

  // ── chapter 4: pen illustrations, drawn when they arrive and again when you hover ──
  const ART: Record<string, string> = {
    ask: `<path class="ln" pathLength="1" d="M10 130h40l8-12 8 12h8l8-38 10 52 7-16h30l10 4h40l8-12 8 12h8l8-30 9 40 6-10h30"/><circle class="red" cx="98" cy="96" r="8"/><path class="ln" pathLength="1" d="M104 88 C 120 60, 150 48, 176 46"/><rect class="qb" x="176" y="24" width="150" height="40" rx="2"/><text class="qt" x="190" y="49">Why is this one tall?</text>`,
    keep: [0, 1, 2, 3].map((i) => `<g transform="translate(${20 + i * 10} ${20 + i * 38})"><rect class="ln fl" pathLength="1" width="250" height="50" rx="2"/><text x="10" y="18">${["14 Dec", "15 Dec", "17 Dec", "today"][i]}</text><path class="ln" pathLength="1" d="M70 34h16l5-8 5 8h5l5-20 6 26 4-8h22l7 3h26l5-8 5 8h5l5-16 6 22 4-6h22"/></g>`).join(""),
    learn: [0, 1, 2].map((i) => `<g transform="translate(${30 + i * 92} ${30 - i * 8})"><rect class="ln fl" pathLength="1" width="120" height="150" rx="2"/><text x="10" y="22">${["AFIB", "1AVB", "RBBB"][i]}</text><path class="ln" pathLength="1" d="${i === 0 ? "M8 90h10l3-3 3 4 3-2 3 2h6l3-26 4 34 3-8h8l3 3 3-2 3 2 3-3h6l3-24 4 30 3-6h10" : i === 1 ? "M8 90h8l3-6 3 6h18l3-26 4 34 3-8h18l3-6 3 6h14l3-24 4 30h6" : "M8 90h12l3-6 3 6h4l3-26 3 30 3-12 3 12h10l4 5h16l3-24 3 28 3-10 3 10h6"}"/></g>`).join(""),
  };
  $$("[data-art]").forEach((s) => { s.setAttribute("viewBox", "0 0 360 200"); s.innerHTML = ART[s.dataset.art!]; s.querySelectorAll<SVGElement>(".ln").forEach((p) => { p.style.strokeDasharray = "1"; p.style.strokeDashoffset = REDUCED ? "0" : "1"; }); });
  function drawArt(scope: Element, dur = 1600) { if (REDUCED) return; scope.querySelectorAll<SVGElement>("[data-art] .ln").forEach((p, i) => { p.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: dur, delay: i * 40, easing: "cubic-bezier(.23,1,.32,1)", fill: "forwards" }); }); }
  $$(".stay article").forEach((a) => on(a, "pointerenter", () => drawArt(a, 1100)));

  // ── chapter 5: measured, not decorated ──
  const CHECKS: [string, string, number][] = [["Georgia", "USA", 0.875], ["CPSC", "China", 0.934], ["Chapman", "China", 0.91], ["Ningbo", "China", 0.913], ["SPH", "China", 0.95]];
  $("[data-checks]").innerHTML = CHECKS.map(([n, c, v], i) => `<tr><td>${n}</td><td class="c">${c}</td><td><div class="bar"><i style="--w:${(((v - 0.5) / 0.5) * 100).toFixed(1)}%;--d:${150 + i * 90}ms"></i></div></td><td class="v">${v.toFixed(3)}</td></tr>`).join("");

  // ── reveal once, as each chapter arrives ──
  const io = new IntersectionObserver((es) => {
    for (const e of es) if (e.isIntersecting) {
      e.target.classList.add("in"); io.unobserve(e.target);
      if (e.target.id === "ch-calls") { sortDots(); }
      if (e.target.id === "ch-stay") drawArt(e.target);
    }
  }, { threshold: 0.15 });
  $$("[data-ch]").forEach((s) => io.observe(s)); offs.push(() => io.disconnect());

  // ── header, rail, footer curtain ──
  const top = $("[data-top]"), rail = $("[data-rail]"), needle = $("[data-needle]"), foot = $("[data-foot]"), wm = $("[data-wordmark]");
  let lastY = 0, topSolid: boolean | null = null, topAway: boolean | null = null, railShow: boolean | null = null, railCur: string | null = "", footVis: boolean | null = null, wmP = -1, needleX = -1;
  function chrome() {
    const y = scrollY, dy = y - lastY; lastY = y;
    const solid = y > 30; if (solid !== topSolid) { topSolid = solid; top.classList.toggle("solid", solid); }
    const away = y > G.heroH * 0.8 && dy > 2 ? true : dy < -2 || y < G.heroH * 0.8 ? false : topAway ?? false; if (away !== topAway) { topAway = away; top.classList.toggle("away", away); }
    const first = G.chs[0], last = G.chs[G.chs.length - 1];
    const show = !!first && y > first.y - G.vh * 0.6 && y < last.y + last.h - G.vh * 0.4; if (show !== railShow) { railShow = show; rail.classList.toggle("show", show); }
    let cur: string | null = null; for (const s of G.chs) { const t = s.y - y; if (t < G.vh * 0.5 && t + s.h > G.vh * 0.5) cur = s.id; }
    if (cur !== railCur) { railCur = cur; rail.querySelectorAll("a").forEach((a) => a.setAttribute("aria-current", String(a.getAttribute("href") === "#" + cur))); }
    if (show && first) { const p = clamp((y + G.vh * 0.5 - first.y) / (last.y + last.h - first.y), 0, 1), x = Math.round(p * (rail.clientWidth - 44)); if (x !== needleX) { needleX = x; needle.style.transform = `translateX(${x}px)`; } }
    const left = G.docH - G.vh - y, fv = left < G.vh * 1.02; if (fv !== footVis) { footVis = fv; foot.style.visibility = fv ? "visible" : "hidden"; }
    if (fv) { const p = Math.round(clamp(1 - left / (G.vh * 0.9), 0, 1) * 200) / 200; if (p !== wmP) { wmP = p; wm.style.strokeDashoffset = String(3800 * (1 - p)); wm.style.fillOpacity = String(sstep(0.7, 1, p)); } }
  }

  // ── smooth scroll (wheel only; keyboard, touch and the scrollbar stay native) ──
  const SC = { target: scrollY, cur: scrollY, active: false, ours: false };
  if (!REDUCED && FINE) {
    on(window, "wheel", (e: WheelEvent) => {
      if (e.ctrlKey || booting) return; const el = e.target as Element; if (el.closest && el.closest("[data-boot]")) return;
      e.preventDefault(); const d = e.deltaMode === 1 ? e.deltaY * 40 : e.deltaMode === 2 ? e.deltaY * innerHeight : e.deltaY;
      if (!SC.active) { SC.cur = scrollY; SC.target = scrollY; }
      SC.target = clamp(SC.target + d, 0, document.documentElement.scrollHeight - innerHeight); SC.active = true;
    }, { passive: false });
    on(window, "scroll", () => { if (!SC.ours) { SC.cur = SC.target = scrollY; } SC.ours = false; }, { passive: true });
  }
  function smooth(dt: number) {
    if (!SC.active) return;
    SC.cur = lerp(SC.cur, SC.target, 1 - Math.exp(-dt * 9));
    if (Math.abs(SC.target - SC.cur) < 0.4) { SC.cur = SC.target; SC.active = false; }
    SC.ours = true; window.scrollTo(0, SC.cur);
  }
  const scrollToEl = (el: Element) => { const y = el.getBoundingClientRect().top + scrollY; if (REDUCED || !FINE) window.scrollTo({ top: y, behavior: REDUCED ? "auto" : "smooth" }); else { SC.cur = scrollY; SC.target = clamp(y, 0, document.documentElement.scrollHeight - innerHeight); SC.active = true; } };
  on(root, "click", (e: MouseEvent) => { const a = (e.target as Element).closest('a[href^="#"]'); if (!a) return; const id = a.getAttribute("href")!.slice(1), el = document.getElementById(id); if (!el) return; e.preventDefault(); scrollToEl(el); });

  // ── cursor: a ring that says what you can do here ──
  const cur = $("[data-cur]"), curLab = $("[data-curlab]");
  const CU = { x: -100, y: -100, rx: -100, ry: -100, lab: "", mode: "" };
  if (FINE && !REDUCED) {
    on(window, "pointermove", (e: PointerEvent) => {
      CU.x = e.clientX; CU.y = e.clientY; cur.classList.add("on");
      const t = e.target as Element, labEl = t.closest?.("[data-cursor]") as HTMLElement | null, hov = t.closest?.("a,button,[data-cursor-hide]");
      const lab = labEl && !hov ? labEl.dataset.cursor! : "", mode = lab ? "lab" : hov ? "hov" : "";
      if (lab !== CU.lab) { CU.lab = lab; curLab.textContent = lab; }
      if (mode !== CU.mode) { cur.classList.toggle("lab", mode === "lab"); cur.classList.toggle("hov", mode === "hov"); CU.mode = mode; }
      // buttons lean toward you (a magnetic pull of a few pixels)
      root.querySelectorAll<HTMLElement>("[data-magnet]").forEach((m) => { const r = m.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, dx = e.clientX - cx, dy = e.clientY - cy, d = Math.hypot(dx, dy), near = d < Math.max(r.width, r.height) * 0.9; m.style.setProperty("--mx", near ? `${clamp(dx * 0.18, -8, 8).toFixed(1)}px` : "0px"); m.style.setProperty("--my", near ? `${clamp(dy * 0.25, -6, 6).toFixed(1)}px` : "0px"); });
    }, { passive: true });
    on(document, "pointerleave", () => cur.classList.remove("on"));
    on(window, "pointerdown", () => cur.classList.add("down")); on(window, "pointerup", () => cur.classList.remove("down"));
  }
  function moveCursor(dt: number) { if (!FINE || REDUCED) return; const k = 1 - Math.exp(-dt * 22); CU.rx = lerp(CU.rx, CU.x, k); CU.ry = lerp(CU.ry, CU.y, k); cur.style.transform = `translate3d(${CU.rx.toFixed(1)}px,${CU.ry.toFixed(1)}px,0)`; }

  // ── the opening film ──
  // Someone walks home along the line the pen draws, feels a flutter, records thirty seconds on their watch, and
  // taps "Open in CardioSense": the watch screen rushes toward you and becomes the page, already beating.
  const boot = $("[data-boot]"); let booting = false;
  function walker(svg: Element, x: number, ground: number, ph: number, raise: number, chest: number, look: number, s: number) {
    const q = <T extends Element>(sel: string) => svg.querySelector(sel) as T;
    const hip = { x, y: ground - 150 * s - Math.abs(Math.sin(ph)) * 3 * s }, sh = { x: x + (3 + 4 * look) * s, y: hip.y - 100 * s };
    const head = { x: sh.x + (5 + 9 * look) * s, y: sh.y - 33 * s + look * 5 * s };
    const leg = (p: number) => { const th = 0.42 * Math.sin(p), kn = Math.max(0, -Math.sin(p + 0.6)) * 0.95 + 0.04; const k = { x: hip.x + Math.sin(th) * 72 * s, y: hip.y + Math.cos(th) * 72 * s }, f = { x: k.x + Math.sin(th - kn) * 70 * s, y: k.y + Math.cos(th - kn) * 70 * s }; return `M${hip.x},${hip.y} L${k.x},${k.y} L${f.x},${f.y} l${12 * s},0`; };
    const arm = (p: number, near: boolean) => {
      let ua = -0.36 * Math.sin(p), fa = ua - 0.3 - 0.25 * Math.max(0, Math.sin(p));
      if (near) { ua = lerp(lerp(ua, 0.35, chest), -0.6, raise); fa = lerp(lerp(fa, 2.6, chest), -1.95, raise); }
      const e0 = { x: sh.x + Math.sin(ua) * 52 * s, y: sh.y + 8 * s + Math.cos(ua) * 52 * s }, w = { x: e0.x + Math.sin(fa) * 48 * s, y: e0.y + Math.cos(fa) * 48 * s };
      return { d: `M${sh.x},${sh.y + 8 * s} L${e0.x},${e0.y} L${w.x},${w.y}`, w, fa };
    };
    const far = arm(ph + Math.PI, false), nr = arm(ph, true);
    const legb = q<SVGPathElement>("[data-legb]"), legf = q<SVGPathElement>("[data-legf]"), armb = q<SVGPathElement>("[data-armb]"), armf = q<SVGPathElement>("[data-armf]");
    legb.setAttribute("d", leg(ph + Math.PI)); legf.setAttribute("d", leg(ph)); armb.setAttribute("d", far.d); armf.setAttribute("d", nr.d);
    for (const [el, wdt] of [[legb, 17], [legf, 17], [armb, 13], [armf, 13]] as const) el.style.strokeWidth = String(wdt * s);
    legb.style.opacity = armb.style.opacity = "0.5";
    // a tapered torso, shoulders wider than hips
    const tw = 22 * s, bw = 15 * s;
    q("[data-torso]").setAttribute("d", `M${sh.x - tw},${sh.y + 4 * s} Q${sh.x},${sh.y - 8 * s} ${sh.x + tw},${sh.y + 4 * s} L${hip.x + bw},${hip.y} Q${hip.x},${hip.y + 10 * s} ${hip.x - bw},${hip.y} Z`);
    const hd = q("[data-head]"); hd.setAttribute("cx", String(head.x)); hd.setAttribute("cy", String(head.y)); hd.setAttribute("r", String(21 * s));
    const ww = q("[data-wwatch]"); ww.setAttribute("x", String(nr.w.x - 8 * s)); ww.setAttribute("y", String(nr.w.y - 9 * s)); ww.setAttribute("width", String(16 * s)); ww.setAttribute("height", String(18 * s)); ww.setAttribute("transform", `rotate(${(-nr.fa * 57.3 + 90).toFixed(1)} ${nr.w.x} ${nr.w.y})`);
    return nr.w;
  }
  function groundPath(W: number, ground: number, upto: number, flutterX: number, flutter: number) {
    let d = `M${(W * 0.04).toFixed(1)},${ground}`;
    for (let x = W * 0.04; x <= upto; x += 3) {
      let y = ground; const dx = x - flutterX;
      if (flutter > 0 && dx > -90 && dx < 160) { const e = Math.exp(-((dx - 30) ** 2) / 3000) * flutter; y -= e * (Math.sin(dx * 0.42) * 16 + Math.sin(dx * 1.3) * 7); }   // an illustrated flutter, not a recording
      d += `L${x.toFixed(1)},${y.toFixed(1)}`;
    }
    return d;
  }
  function runBoot() {
    if (!rec) return;
    booting = true; root.classList.add("booting"); boot.hidden = false; boot.style.opacity = "1"; html.style.overflow = "hidden"; window.scrollTo(0, 0);
    const W = innerWidth, Hh = innerHeight, ground = Hh * 0.8, s = clamp(Math.min(Hh / 900, W / 620), 0.55, 1.15);
    const scene = $("[data-scene]"), walk = $("[data-walk]"), watch = $("[data-watch]"), finger = $("[data-finger]"), say = $("[data-say]"), time = $("[data-time]"), bar = $("[data-bootbar]");
    const g = $("[data-ground]"), wctx = $<HTMLCanvasElement>("[data-wcv]").getContext("2d")!, wfill = $("[data-wfill]"), wopen = $("[data-wopen]"), wmsg = $("[data-wmsg]"), wsec = $("[data-wsec]");
    scene.style.transform = ""; scene.style.opacity = "1"; watch.style.opacity = "0"; finger.style.opacity = "0"; wfill.style.opacity = "0"; wopen.style.opacity = "0"; time.style.opacity = "1";
    const lines: [number, string][] = [[0, "Walking home."], [3000, "A flutter in the chest."], [3900, "Is that normal?"], [5100, "Thirty seconds on the watch."], [7300, "Then a second opinion."]];
    let lineI = -1, done = false, opened = false; const t0 = performance.now(), END = 9400;
    const ww0 = Math.min(250, W * 0.62), sc0 = ww0 / 250, cx = W / 2 - ww0 / 2, cy = Hh / 2 - (300 * sc0) / 2 + 20;
    const open = () => { if (opened) return; opened = true; heroIn(); };
    const finish = () => {
      if (done) return; done = true; open(); booting = false; html.style.overflow = "";
      boot.animate([{ opacity: Number(boot.style.opacity || 1) }, { opacity: 0 }], { duration: REDUCED ? 0 : 420, easing: "ease-out", fill: "forwards" }).onfinish = () => { boot.hidden = true; root.classList.remove("booting"); measure(); };
      root.classList.remove("booting");
    };
    bootFinish = finish;
    function tick(now: number) {
      if (done || !alive) return; const t = now - t0;
      bar.style.transform = `scaleX(${clamp(t / END, 0, 1).toFixed(3)})`;
      const li = lines.reduce((a, [at], i) => (t >= at ? i : a), 0); if (li !== lineI) { lineI = li; say.classList.add("out"); setTimeout(() => { say.textContent = lines[li][1]; say.classList.remove("out"); }, lineI === 0 ? 0 : 260); }
      // 0–3 s: the pen draws the ground; someone walks home along it
      const walkEnd = 3000, walkU = clamp(t / walkEnd, 0, 1), ease = 1 - (1 - walkU) ** 2.4, x = W * lerp(0.1, 0.44, ease);
      const ph = (Math.min(t, walkEnd) / 1000) * Math.PI * 2 * 0.9 * (1 - walkU * 0.2), settle = sstep(walkEnd - 250, walkEnd + 150, t);
      const fl = sstep(2900, 3150, t) * (1 - sstep(3700, 4200, t)), chest = sstep(3000, 3350, t) * (1 - sstep(3850, 4150, t)), raise = sstep(4000, 4500, t);
      g.setAttribute("d", groundPath(W, ground, W * (0.04 + 0.92 * clamp(t / 2600, 0, 1)), x + 60 * s, fl));
      const wrist = walker(walk, x, ground, lerp(ph, Math.round(ph / Math.PI) * Math.PI, settle), raise, chest, raise, s);
      // 4.5–5.4 s: the camera pushes in on the wrist, and the watch takes over
      if (t > 4500) {
        const u = sstep(4500, 5400, t), z = lerp(1, 8, u * u);
        scene.style.transform = `translate(${wrist.x}px,${wrist.y}px) scale(${z}) translate(${-wrist.x}px,${-wrist.y}px)`; scene.style.opacity = String(1 - sstep(5000, 5400, t)); time.style.opacity = String(1 - u);
        const f = sstep(4800, 5400, t), s0 = (18 / 250) * z;
        watch.style.opacity = String(sstep(4800, 5000, t));
        if (t < 7700) watch.style.transform = `translate(${lerp(wrist.x - 9, cx, f)}px,${lerp(wrist.y - 11, cy, f)}px) scale(${lerp(s0, sc0, f)})`;
      }
      // 5.4–5.9 s: a finger rests on the crown
      if (t > 5300 && t < 7700) { const fu = sstep(5300, 5700, t) * (1 - sstep(7000, 7300, t)); finger.style.opacity = String(fu); finger.style.transform = `translate(${cx + 266 * sc0 - 10 + (1 - fu) * 50}px,${cy + 105 * sc0 - 10 + (1 - fu) * 30}px) rotate(-62deg) scale(${sc0})`; }
      // 5.8–7.3 s: lead I from the wrist, the real one, drawn as it is recorded (shown sped up)
      const rc = clamp((t - 5800) / 1500, 0, 1);
      if (t > 5800) {
        const c = wctx, w = 420, h = 200; c.clearRect(0, 0, w, h); c.strokeStyle = "#efe7da"; c.lineWidth = 3; c.lineJoin = "round"; c.beginPath();
        const span = 3000, end = 1200 + rc * 5000;
        for (let xx = 0; xx <= w * Math.min(1, rc * 1.7); xx += 2) { const tt = end - span + (xx / w) * span, yy = h * 0.6 - sampleAt(LI, tt) * 200; if (xx) c.lineTo(xx, yy); else c.moveTo(xx, yy); } c.stroke();
        wsec.textContent = `${Math.round(rc * 30)} s`; wmsg.textContent = rc < 1 ? "Recording. Keep still. (Shown sped up.)" : "Done: 30 seconds recorded.";
      }
      if (t > 7300) wopen.style.opacity = String(sstep(7300, 7500, t));
      // 7.9 s: the tap
      if (t > 7700 && t < 8000) wopen.classList.toggle("pressed", t > 7800 && t < 7950);
      // 8.0–9.2 s: the screen rushes toward you, turns to paper, and the page is already there underneath
      if (t > 8000) {
        open(); const u = sstep(8000, 9200, t), e2 = u * u * (3 - 2 * u), Z = 1.35 * Math.max(W / (206 * sc0), Hh / (256 * sc0)), z = sc0 * lerp(1, Z, e2 * e2);
        watch.style.transform = `translate(${W / 2 - 125 * z}px,${Hh / 2 - 150 * z}px) scale(${z})`;
        wfill.style.opacity = String(sstep(0.1, 0.5, u)); boot.style.opacity = String(1 - sstep(0.55, 1, u));
      }
      if (t > END) return finish();
      requestAnimationFrame(tick);
    }
    if (REDUCED) return storyboard();
    requestAnimationFrame(tick);
  }
  let bootFinish: () => void = () => {};
  /** Reduced motion: the same story as four still frames, read at your own pace. */
  function storyboard() {
    boot.hidden = true; html.style.overflow = "hidden";
    const wrap = document.createElement("div"); wrap.className = "story paper"; wrap.setAttribute("role", "dialog"); wrap.setAttribute("aria-label", "The story, in four frames");
    const fig = `<path class="ground" data-ground/><g><path class="limb" data-legb/><path class="limb" data-armb/><path class="body" data-torso/><path class="limb" data-legf/><circle class="body" data-head/><path class="limb" data-armf/><rect class="wb" data-wwatch rx="2"/></g>`;
    const caps = ["Walking home, on a normal Tuesday.", "A flutter in the chest.", "Thirty seconds recorded on the watch.", "Opened in CardioSense: the recording, read in plain words."];
    wrap.innerHTML = `<div><ol>${caps.map((c, i) => `<li><svg viewBox="0 0 400 300" class="boot" style="position:relative;inset:auto;background:var(--sheet)">${i < 3 ? fig : ""}</svg><p>${c}</p></li>`).join("")}</ol><button class="btn go" data-go>Continue to the page</button></div>`;
    root.appendChild(wrap);
    const svgs = Array.from(wrap.querySelectorAll("svg"));
    walker(svgs[0], 150, 250, 0.9, 0, 0, 0, 0.62); (svgs[0].querySelector("[data-ground]") as Element).setAttribute("d", "M20,250 L380,250");
    walker(svgs[1], 170, 250, Math.PI, 0, 1, 0, 0.62); (svgs[1].querySelector("[data-ground]") as Element).setAttribute("d", groundPath(400, 250, 380, 205, 1).replace(/^M[^L]*/, "M20,250"));
    walker(svgs[2], 170, 250, Math.PI, 1, 0, 1, 0.62); (svgs[2].querySelector("[data-ground]") as Element).setAttribute("d", "M20,250 L380,250");
    let d = ""; for (let x = 0; x <= 300; x += 2) d += `${x ? "L" : "M"}${50 + x},${(170 - sampleAt(II, 1000 + x * 10) * 40).toFixed(1)}`;
    svgs[3].innerHTML = `<path d="M60 120 C 60 60, 110 40, 150 70 C 190 40, 240 60, 240 120 C 240 160, 190 190, 150 210 C 110 190, 60 160, 60 120 Z" fill="none" stroke="var(--flesh)" stroke-width="2.5" transform="translate(140 34) scale(.4)"/><path d="${d}" fill="none" stroke="var(--ink)" stroke-width="1.6"/>`;
    const go = wrap.querySelector("[data-go]") as HTMLElement; go.focus();
    on(go, "click", () => { wrap.remove(); html.style.overflow = ""; heroIn(); root.classList.remove("booting"); measure(); });
  }
  function heroIn() {
    root.classList.remove("booting");
    root.querySelectorAll(".hero .rv").forEach((el) => el.classList.add("in"));
    hw.classList.add("on"); H.sq = 0.55; H.sqV = 0;
    const body = $("[data-body]") as unknown as SVGPathElement; body.style.strokeDasharray = "1";
    if (!REDUCED) body.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 1600, easing: "cubic-bezier(.23,1,.32,1)", fill: "forwards" }); else body.style.strokeDashoffset = "0";
    setTimeout(measure, 1100);
  }
  on($("[data-skip]"), "click", () => bootFinish());
  on(window, "keydown", (e: KeyboardEvent) => { if (booting && e.key === "Escape") bootFinish(); });
  on(window, "wheel", () => { if (booting) bootFinish(); }, { passive: true });
  on(window, "touchmove", () => { if (booting) bootFinish(); }, { passive: true });
  on($("[data-replay]"), "click", () => { window.scrollTo(0, 0); SC.active = false; SC.cur = SC.target = 0; hw.classList.remove("on"); runBoot(); });

  // ── one loop ──
  let last = performance.now(), lastBeat = -1, where = "hero";
  const report = (e: unknown) => { if (!(report as unknown as { n?: number }).n) { (report as unknown as { n: number }).n = 1; console.error(e); } };
  function frame(now: number) {
    if (!alive) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    try { smooth(dt); moveCursor(dt); } catch (e) { report(e); }
    if (clock && rec && G.ok) {
      if (S.playing) S.t += dt * 1000;
      if (S.snapTo != null && !drag) { const a = -180 * (S.t - S.snapTo) - 26 * S.vel; S.vel += a * dt; S.t += S.vel * dt; if (Math.abs(S.t - S.snapTo) < 0.2 && Math.abs(S.vel) < 0.5) { S.t = S.snapTo; S.vel = 0; } }
      const bLive = clock.beatAt(S.t), ht = heartTime(), b = S.held ? clock.beatAt(ht) : bLive;
      const n = Math.floor(S.t / clock.T) * clock.R.length + bLive.beatIdx;
      if (n !== lastBeat && bLive.d1 < 60 && S.playing) { lastBeat = n; try { onBeat(n); } catch (e) { report(e); } }
      try { const st = G.strip.y - scrollY; if (st < G.vh && st + G.strip.h > 0) drawStrip(); } catch (e) { report(e); }
      try { where = placeHeart(dt); if (P.visible && !booting) { drawHeart(b, dt); adapt(dt); } } catch (e) { report(e); }
      try { drawWire(bLive, where); readout(b); } catch (e) { report(e); }
      try { const bt = G.chs[1]; if (bt && bt.y - scrollY < G.vh && bt.y + bt.h - scrollY > 0) drawBeat(ht); } catch (e) { report(e); }
      if (b.key !== stepKey) { stepKey = b.key; steps.querySelectorAll<HTMLElement>("li[data-k]").forEach((li) => li.classList.toggle("on", li.dataset.k === b.key)); }
      try { updateSeams(); updateBelt(); chrome(); } catch (e) { report(e); }
      if (dirty.bad) { dirty.bad = false; drawBad(); }
    }
    raf = requestAnimationFrame(frame);
  }

  // ── start ──
  history.scrollRestoration = "manual";
  syncTheme();
  boot.hidden = false;
  Promise.all([fetch("/home/recording.json").then((r) => r.json()), fetch("/home/heart-mesh.json").then((r) => r.json())]).then(([r, mesh]) => {
    if (!alive) return;
    rec = r as Recording; clock = makeClock(rec); II = decodeLead(rec.II); LI = decodeLead(rec.I); BAD = decodeLead(rec.badII);
    $("[data-hr]").textContent = String(rec.m.hr);
    renderAnswers(); renderSteps(); measure(); void initHeart(mesh);
    if (REDUCED) { S.playing = false; selectNear(clock.R[2]); }
    runBoot();
  }).catch((e) => { console.error("home: could not load the demo recording", e); boot.hidden = true; root.classList.remove("booting"); heroIn(); });
  const ro = new ResizeObserver(() => requestAnimationFrame(() => { if (alive) { measure(); H.gl?.resize(G.hs, H.scale); } })); ro.observe(document.body); offs.push(() => ro.disconnect());
  on(window, "resize", () => measure());
  raf = requestAnimationFrame(frame);
  (window as unknown as { __HOME: unknown }).__HOME = { S, H, P, G, selectNear, resume, finishBoot: () => bootFinish() };
  return () => { alive = false; cancelAnimationFrame(raf); offs.forEach((f) => f()); H.gl?.dispose(); html.style.overflow = ""; };
}

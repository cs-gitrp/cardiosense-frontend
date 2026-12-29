/** The home page's engine. One loop draws the world (./world.ts) behind the page and moves its camera as you
 *  scroll from chapter to chapter; the same world plays the opening film. Everything is timed by the real
 *  recording's heartbeat (./beat.ts), and every number shown comes from the stored reading. */
import { scrollIntent } from "@/lib/scrollIntent";
import { canSound, createHeartVoice, type HeartVoice } from "@/lib/sound/heartSound";
import { clamp, decodeLead, lerp, makeClock, mod, sstep, type Beat, type Phase, type Recording } from "./beat";
import { createWordmark } from "./wordmark";
import { Camera, ContourHeart, drawAxes, drawFigure, drawGlyph, drawLoop, figureGeometry, frankToWorld, LEADS12, vcgFrom, v3, worldToFrank, type V3, type WorldData } from "./world";

type Opts = { setTheme: (t: "light" | "dark") => void };
type Stage = { hx: number; hy: number; dist: number; yaw: number; pitch: number; heart: number; loop: number; axes: number; sats: number; stars: number; ribbon: number };
const KEYS: (keyof Stage)[] = ["hx", "hy", "dist", "yaw", "pitch", "heart", "loop", "axes", "sats", "stars", "ribbon"];

const PHT: Record<Phase, string> = { pr: "Atria squeeze, then a pause", qrs: "Ventricles fire", stt: "Squeeze, then recover", rest: "Rest and refill" };
const GLYPHS: Record<string, string> = {
  watch: "M36 4 L38 18 M64 4 L62 18 M36 96 L38 82 M64 96 L62 82 M38 18 h24 a16 16 0 0 1 16 16 v32 a16 16 0 0 1 -16 16 h-24 a16 16 0 0 1 -16 -16 v-32 a16 16 0 0 1 16 -16 z M31 54 h6 l2 -4 2 4 h2 l2.5 -13 3 18 2 -5 h8",
  print: "M18 8 h46 l18 18 v66 h-64 z M64 8 v18 h18 M24 44 h6 l2 -4 2 4 h2 l2.5 -13 3 18 2 -5 h9 M24 68 h6 l2 -4 2 4 h2 l2.5 -13 3 18 2 -5 h9",
  photo: "M35 4 h30 a9 9 0 0 1 9 9 v74 a9 9 0 0 1 -9 9 h-30 a9 9 0 0 1 -9 -9 v-74 a9 9 0 0 1 9 -9 z M44 11 h12 M33 54 h5 l2 -4 2 4 h2 l2 -12 3 16 2 -4 h9",
  file: "M22 6 h40 l18 18 v70 h-58 z M62 6 v18 h18 M28 48 h6 l2 -4 2 4 h2 l2.5 -13 3 18 2 -5 h9 M30 72 h40 M30 82 h26",
};
const SRC_KEYS = ["watch", "print", "photo", "file"];

export function startHome(root: HTMLElement, opts: Opts): () => void {
  const $ = <T extends Element = HTMLElement>(s: string) => root.querySelector(s) as T;
  const $$ = <T extends Element = HTMLElement>(s: string) => Array.from(root.querySelectorAll(s)) as T[];
  const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches, FINE = matchMedia("(hover: hover) and (pointer: fine)").matches;
  const html = document.documentElement;
  let alive = true, raf = 0, booting = false;
  const offs: (() => void)[] = [];
  const on = (t: Window | Element | Document, ev: string, f: (e: never) => void, o?: AddEventListenerOptions) => { t.addEventListener(ev, f as EventListener, o); offs.push(() => t.removeEventListener(ev, f as EventListener, o)); };

  // ── theme (the app's own preference): Day / Night ──
  const VC: Record<string, string> = {};
  const css = (n: string) => VC[n] ?? (VC[n] = getComputedStyle(root).getPropertyValue(n).trim());
  const themeName = () => (html.getAttribute("data-theme") === "dark" ? "dark" : "light");
  let dirtyAsk = true, dirtyOutT = true;
  const syncTheme = () => { for (const k in VC) delete VC[k]; dirtyOutT = true; $$("[data-theme-set]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.themeSet === themeName()))); dirtyAsk = true; };
  $$("[data-theme-set]").forEach((b) => on(b, "click", () => { const t = b.dataset.themeSet as "light" | "dark"; html.setAttribute("data-theme", t); opts.setTheme(t); syncTheme(); }));
  const mo = new MutationObserver(syncTheme); mo.observe(html, { attributes: true, attributeFilter: ["data-theme"] }); offs.push(() => mo.disconnect());

  // ── data ──
  let rec: Recording | null = null, clock: ReturnType<typeof makeClock> | null = null, heart: ContourHeart | null = null;
  let II: Float32Array = new Float32Array(0), LI: Float32Array = new Float32Array(0);
  let vClean: ReturnType<typeof vcgFrom> | null = null, vNoisy: ReturnType<typeof vcgFrom> | null = null, vFs = 250;
  const sampleAt = (a: Float32Array, ms: number) => { if (!rec || !a.length) return 0; const T = clock!.T, p = (mod(ms, T) / 1000) * rec.fs, i = Math.floor(p), f = p - i; return lerp(a[i % a.length], a[(i + 1) % a.length], f); };
  const vAt = (v: NonNullable<typeof vClean>, ms: number): V3 => { const T = clock!.T, i = Math.floor((mod(ms, T) / 1000) * vFs) % v.n; return [v.x[i], v.y[i], v.z[i]]; };
  const S = { t: 2600, playing: !REDUCED, held: false, sel: 0, heldAt: 0, vel: 0, snapTo: null as number | null };
  const heartTime = () => (S.held ? S.sel - 300 + mod((performance.now() - S.heldAt) * 0.25, 1000) : S.t);

  // ── the world canvas ──
  const cv = $<HTMLCanvasElement>("[data-world]"), ctx = cv.getContext("2d")!, cam = new Camera();
  let W = 0, H = 0, DPR = 1;
  const Q = { scale: Math.min(1.5, devicePixelRatio || 1), detail: 1, n: 0, acc: 0 };
  function sizeWorld() {   // resizing a canvas clears it, so only do it when the window or the quality really changed
    W = innerWidth; H = innerHeight; DPR = Q.scale; cam.w = W; cam.h = H;
    const pw = Math.round(W * DPR), ph = Math.round(H * DPR); if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
  }
  const penFor = (c: CanvasRenderingContext2D, dpr: number) => ({ ctx: c, ink: css("--ink"), accent: css("--accent"), faint: css("--faint"), dpr, flesh: css("--flesh"), vessel: css("--vessel"), artery: css("--artery"), spark: css("--spark"), glow: themeName() === "dark" });
  const pen = () => penFor(ctx, DPR);
  const PHONE = () => innerWidth < 860;

  // ── layout, measured once; the stage keyframes come from each section ──
  const G = { ok: false, secs: [] as { id: string; y: number; h: number; k: Stage }[], docH: 0, heroH: 0, seams: [] as { el: HTMLElement; y: number; h: number; w: number }[], foot: 0 };
  const seamState: { len: number; p: number; path: SVGPathElement; dot: SVGCircleElement; tag: HTMLElement }[] = [];
  function buildSeams() {
    if (!rec || !clock) return; seamState.length = 0;
    G.seams.forEach((sm, i) => {
      const path = sm.el.querySelector("path")!, dot = sm.el.querySelector("circle")!, tag = sm.el.querySelector(".tag") as HTMLElement;
      const base = sm.h * 0.72, t0 = 1500 + i * 1700; let d = "";
      for (let x = 0; x <= sm.w; x += 2) d += `${x ? "L" : "M"}${x},${(base - sampleAt(II, t0 + x / 0.1) * 40).toFixed(1)}`;   // 25 mm/s, 10 mm/mV at 4 px/mm
      path.setAttribute("d", d); path.setAttribute("pathLength", "1"); path.style.strokeDasharray = "1"; path.style.strokeDashoffset = "1";
      seamState.push({ len: path.getTotalLength(), p: -1, path, dot, tag });
    });
  }
  function updateSeams() {
    G.seams.forEach((sm, i) => {
      const st = seamState[i]; if (!st) return; const top = sm.y - scrollY; if (top > innerHeight + 40 || top + sm.h < -40) return;
      const p = REDUCED ? 1 : Math.round(clamp((innerHeight - top) / (innerHeight * 0.8), 0, 1) * 400) / 400; if (p === st.p) return; st.p = p;
      st.path.style.strokeDashoffset = String(1 - p); const pt = st.path.getPointAtLength(p * st.len);
      st.dot.setAttribute("cx", pt.x.toFixed(1)); st.dot.setAttribute("cy", pt.y.toFixed(1)); st.dot.style.opacity = p > 0.001 && p < 0.999 ? "1" : "0";
      st.tag.style.transform = `translateX(${clamp(pt.x - 12, 16, sm.w - 280).toFixed(1)}px)`;
    });
  }
  // the footer: the name, as a small cast of characters (./wordmark.ts)
  const wmEl = $("[data-wm]"), wmk = createWordmark(wmEl, { reduced: REDUCED, onPoke: () => { if (FINE) { cur.classList.remove("beat"); void cur.offsetWidth; cur.classList.add("beat"); } } });
  let wmH = 1;
  function updateWordmark(now: number, dt: number) { const top = G.foot - scrollY; if (top > innerHeight + 50) { wmk.update(now, dt, 0); return; } wmk.update(now, dt, clamp((innerHeight - top) / Math.max(1, wmH), 0, 1)); }

  // ── headlines lean toward the cursor: each letter thickens and widens a little as you pass ──
  type Letter = { el: HTMLElement; x: number; y: number; f: number; h2: boolean };
  let letters: Letter[] = [];
  function splitHeadings() {
    $$(".display").forEach((h) => {
      if (h.dataset.split) return; h.dataset.split = "1"; h.setAttribute("aria-label", (h.textContent || "").replace(/\s+/g, " ").trim());
      const walk = (n: Node) => {
        if (n.nodeType === 3) {
          const frag = document.createDocumentFragment(), parts = (n.textContent || "").split(/(\s+)/);
          for (const part of parts) {
            if (!part) continue; if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(part)); continue; }
            const w = document.createElement("span"); w.className = "w"; w.setAttribute("aria-hidden", "true");
            for (const ch of Array.from(part)) { const l = document.createElement("span"); l.className = "l"; l.textContent = ch; w.appendChild(l); }
            frag.appendChild(w);
          }
          n.parentNode!.replaceChild(frag, n);
        } else Array.from(n.childNodes).forEach(walk);
      };
      Array.from(h.childNodes).forEach(walk);
    });
  }
  function headingsMeasure() { const sy = scrollY; letters = $$(".display .l").map((el) => { const r = el.getBoundingClientRect(); return { el, x: r.left + r.width / 2, y: r.top + r.height / 2 + sy, f: 0, h2: el.closest("h1,.huge") == null }; }); }
  function updateLetters(dt: number) {
    if (!FINE || REDUCED) return; const sy = scrollY;
    for (const L of letters) {
      const y = L.y - sy; if (y < -80 || y > innerHeight + 80) { if (L.f) { L.f = 0; L.el.style.fontVariationSettings = ""; } continue; }
      const d = Math.hypot(L.x - CU.x, y - CU.y), tgt = d < 200 ? (1 - d / 200) ** 2 : 0;
      if (Math.abs(tgt - L.f) < 0.004 && (tgt === 0 ? L.f === 0 : true)) continue;
      L.f = Math.abs(tgt - L.f) < 0.01 ? tgt : lerp(L.f, tgt, 1 - Math.exp(-dt * 14));
      L.el.style.fontVariationSettings = L.f < 0.005 ? "" : `"wdth" ${(112 + (L.h2 ? 4 : 12) * L.f).toFixed(1)}, "wght" ${(620 + (L.h2 ? 130 : 200) * L.f).toFixed(0)}`;
    }
  }

  // ── the cursor carries the pulse: a trail that spikes on each real beat; a click leaves a ring and one drawn beat ──
  const tcv = $<HTMLCanvasElement>("[data-trail]"), tctx = tcv.getContext("2d")!;
  const TRAIL: { x: number; y: number; t: number }[] = [], FX: { x: number; y: number; t: number; kind: "ring" | "beat" }[] = []; let spikeAt = -1e9, trailOn = false;
  function sizeTrail() { tcv.width = innerWidth; tcv.height = innerHeight; }
  const QRS = (u: number) => (u < 0.18 ? -0.18 * Math.sin((u / 0.18) * Math.PI) : u < 0.5 ? Math.sin(((u - 0.18) / 0.32) * Math.PI) : u < 0.68 ? -0.35 * Math.sin(((u - 0.5) / 0.18) * Math.PI) : 0);
  function drawTrail(now: number) {
    if (!FINE || REDUCED) return;
    while (TRAIL.length && now - TRAIL[0].t > 720) TRAIL.shift(); while (FX.length && now - FX[0].t > 1100) FX.shift();
    const busy = TRAIL.length > 1 || FX.length > 0; if (!busy && !trailOn) return; trailOn = busy;
    const c = tctx; c.clearRect(0, 0, tcv.width, tcv.height); if (!busy) return;
    const ink = css("--ink"), acc = css("--accent");
    // the trail, with a QRS travelling down it after each beat
    if (TRAIL.length > 1) {
      const sp = (now - spikeAt) / 420; c.lineWidth = 1.8; c.lineJoin = "round"; c.lineCap = "round";
      for (let i = 1; i < TRAIL.length; i++) {
        const a = TRAIL[i - 1], b = TRAIL[i], age = (now - b.t) / 720, u = i / (TRAIL.length - 1);
        const tx = b.x - a.x, ty = b.y - a.y, l = Math.hypot(tx, ty) || 1, nx = -ty / l, ny = tx / l;
        const ph = (1 - u - sp) / 0.22, k = ph >= 0 && ph <= 1 && sp < 1.2 ? QRS(ph) * 16 : 0;
        c.globalAlpha = (1 - age) * 0.8; c.strokeStyle = k ? acc : ink; c.beginPath(); c.moveTo(a.x + nx * (i > 1 ? prevK : 0), a.y + ny * (i > 1 ? prevK : 0)); c.lineTo(b.x + nx * k, b.y + ny * k); c.stroke(); prevK = k;
      }
    }
    // clicks: a ring, and one beat drawn from the point you pressed
    for (const f of FX) {
      const u = clamp((now - f.t) / 1100, 0, 1); c.globalAlpha = Math.max(0, 1 - u);   // frame time can trail the click by a few ms c.strokeStyle = acc; c.lineWidth = 1.5;
      c.beginPath(); c.arc(f.x, f.y, 8 + 46 * (1 - (1 - Math.min(1, u * 1.6)) ** 3), 0, 7); c.stroke();
      if (f.kind === "beat") {
        const draw = Math.min(1, u * 2.2), W2 = 74; c.strokeStyle = ink; c.lineWidth = 1.6; c.beginPath();
        for (let i = 0; i <= 60 * draw; i++) { const v = i / 60, x = f.x + v * W2, bump = v < 0.18 ? Math.sin((v / 0.18) * Math.PI) * 3 : 0, q = v > 0.3 && v < 0.5 ? QRS((v - 0.3) / 0.2) * 20 : 0, tw = v > 0.62 && v < 0.9 ? Math.sin(((v - 0.62) / 0.28) * Math.PI) * 6 : 0; const y = f.y - bump - q - tw; if (i) c.lineTo(x, y); else c.moveTo(x, y); }
        c.stroke();
      }
    }
    c.globalAlpha = 1;
  }
  let prevK = 0;
  function measure() {
    const sy = scrollY;
    G.secs = $$("[data-stage]").map((s) => { const r = s.getBoundingClientRect(); const k = JSON.parse((PHONE() && s.dataset.stageM) || s.dataset.stage!) as Stage; return { id: s.id, y: r.top + sy, h: r.height, k }; });
    G.docH = document.documentElement.scrollHeight; G.heroH = $(".hero").offsetHeight; G.ok = true; sizeWorld(); dirtyAsk = true; dirtyOut = true;
    G.seams = $$("[data-seam]").map((el) => { const r = el.getBoundingClientRect(); return { el, y: r.top + sy, h: r.height, w: r.width }; }); buildSeams();
    wmk.fit(); { const r = wmEl.getBoundingClientRect(); G.foot = r.top + sy; wmH = r.height; } headingsMeasure();
  }
  const P: Stage = { hx: 0.5, hy: 0.5, dist: 12, yaw: 0, pitch: 0, heart: 1, loop: 1, axes: 0, sats: 0, stars: 0, ribbon: 0 };
  let intro = 0, introFrom: Stage | null = null;   // just after the opening, the camera eases from the film's last frame into the page
  function stageAt(sy: number): { k: Stage; cur: string } {
    const s = G.secs; if (!s.length) return { k: P, cur: "" };
    const vh = innerHeight, anchor = (i: number) => s[i].y - vh * 0.3;
    let i = 0; while (i < s.length - 1 && sy >= anchor(i + 1)) i++;
    const a = anchor(i), b = i < s.length - 1 ? anchor(i + 1) : a + 1, span = Math.min(b - a, vh * 0.95), u = i < s.length - 1 ? sstep(0.05, 1, (sy - (b - span)) / span) : 0;
    const k = {} as Stage; for (const key of KEYS) k[key] = lerp(s[i].k[key], s[Math.min(i + 1, s.length - 1)].k[key], u);
    let cur = s[0].id; for (const q of s) if (q.y - sy < vh * 0.55) cur = q.id;
    return { k, cur };
  }

  // ── the hero's paper: lead II leaves the heart and runs out across the page ──
  const ribbon = $("[data-ribbon]"), phaseEl = $("[data-phase]"); const PXMS = 0.1, MV = 40;
  function ribbonGeom() { const left = cam.project([-1.95, 0, 0]); const penX = clamp(isNaN(left[0]) ? W * 0.5 : left[0] - 26, W * 0.38, W - 60); const y0 = H - 180, h = 150; return { penX, y0, h, base: y0 + h * 0.6 }; }
  function drawRibbon(alpha: number) {
    if (alpha <= 0.01 || !rec || !clock) return;
    const c = ctx, g = ribbonGeom(), x0 = PHONE() ? 0 : 40, ink = css("--ink"), acc = css("--accent");
    c.save(); c.globalAlpha = alpha;
    c.lineWidth = 1; c.strokeStyle = acc; c.globalAlpha = alpha * 0.1; c.beginPath();       // a strip of ECG grid, only where the line runs
    const off = mod(S.t * PXMS, 20);
    for (let x = g.penX - off; x > x0; x -= 4) { c.moveTo(Math.round(x) + 0.5, g.y0); c.lineTo(Math.round(x) + 0.5, g.y0 + g.h); }
    for (let y = g.y0; y <= g.y0 + g.h; y += 4) { c.moveTo(x0, y + 0.5); c.lineTo(g.penX, y + 0.5); }
    c.stroke(); c.globalAlpha = alpha * 0.22; c.beginPath();
    for (let x = g.penX - off; x > x0; x -= 20) { c.moveTo(Math.round(x) + 0.5, g.y0); c.lineTo(Math.round(x) + 0.5, g.y0 + g.h); }
    for (let y = g.y0; y <= g.y0 + g.h; y += 20) { c.moveTo(x0, y + 0.5); c.lineTo(g.penX, y + 0.5); }
    c.stroke();
    const X = (ms: number) => g.penX + (ms - S.t) * PXMS, B = clock.B;
    if (S.held) for (const [a, b] of [[B.p_on, B.qrs_on], [B.qrs_on, B.qrs_off], [B.qrs_off, B.t_off]]) { c.globalAlpha = alpha * (a === B.qrs_on ? 0.16 : 0.08); c.fillStyle = acc; c.fillRect(X(S.sel + a), g.y0, X(S.sel + b) - X(S.sel + a), g.h); }
    c.globalAlpha = alpha; c.strokeStyle = ink; c.lineWidth = 1.6; c.lineJoin = "round"; c.beginPath();   // min/max per pixel: no spike is lost
    const t0 = S.t - (g.penX - x0) / PXMS; let first = true;
    for (let tb = Math.floor(t0 / 10) * 10; tb < S.t; tb += 10) { let lo = Infinity, hi = -Infinity; for (let tt = tb; tt < Math.min(tb + 10, S.t); tt += 2) { const v = sampleAt(II, tt); if (v < lo) lo = v; if (v > hi) hi = v; } if (lo === Infinity) continue; const x = X(tb); if (first) { c.moveTo(x, g.base - lo * MV); first = false; } c.lineTo(x, g.base - lo * MV); if (hi - lo > 0.004) c.lineTo(x + 0.5, g.base - hi * MV); }
    const py = g.base - sampleAt(II, S.t) * MV; c.lineTo(g.penX, py); c.stroke();
    const hb = cam.project([0.2, -1.45, 0.5]);                                                         // the lead wire from the heart to the pen
    if (!isNaN(hb[0])) { c.globalAlpha = alpha * 0.5; c.lineWidth = 1.2; c.beginPath(); c.moveTo(hb[0], hb[1]); c.quadraticCurveTo(hb[0] - 10, (hb[1] + py) / 2 + 40, g.penX, py); c.stroke(); }
    c.globalAlpha = alpha; c.fillStyle = acc; c.beginPath(); c.arc(g.penX, py, 4.5, 0, 7); c.fill();
    c.restore();
  }
  let drag: { x: number; t: number; lx: number; lt: number; v: number } | null = null;
  on(ribbon, "pointerdown", (e: PointerEvent) => { ribbon.setPointerCapture(e.pointerId); drag = { x: e.clientX, t: S.t, lx: e.clientX, lt: performance.now(), v: 0 }; S.playing = false; S.snapTo = null; ribbon.classList.add("dragging"); });
  on(ribbon, "pointermove", (e: PointerEvent) => { if (!drag) return; const now = performance.now(), dx = e.clientX - drag.lx; drag.v = lerp(drag.v, -dx / PXMS / Math.max(1, now - drag.lt), 0.5); drag.lx = e.clientX; drag.lt = now; S.t = drag.t - (e.clientX - drag.x) / PXMS; S.held = false; });
  const endDrag = () => { if (!drag) return; selectNear(S.t + drag.v * 260); drag = null; ribbon.classList.remove("dragging"); };
  on(ribbon, "pointerup", endDrag); on(ribbon, "pointercancel", endDrag);
  on(ribbon, "keydown", (e: KeyboardEvent) => { if (!clock) return; if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); selectNear((S.held ? S.sel : S.t) + (e.key === "ArrowRight" ? 1 : -1) * rec!.m.rr * 0.9); } if (e.key === " " || e.key === "Enter") { e.preventDefault(); if (S.held) resume(); else selectNear(S.t); } });
  function selectNear(t: number) { if (!clock) return; const best = clock.nearestR(t); S.snapTo = best; S.sel = best; S.held = true; S.heldAt = performance.now(); S.playing = false; $("[data-play]").hidden = false; const idx = clock.beatAt(best).beatIdx + 1; ribbon.setAttribute("aria-valuenow", String(idx)); ribbon.setAttribute("aria-valuetext", `Beat ${idx} of ${clock.R.length}, held: PR ${rec!.m.pr} ms, QRS ${rec!.m.qrs} ms, QT ${rec!.m.qt} ms`); }
  function resume() { S.held = false; S.playing = true; S.snapTo = null; $("[data-play]").hidden = true; }
  on($("[data-play]"), "click", resume);

  // ── your view: drag to orbit (it stays where you leave it in "Twelve views", drifts home elsewhere) ──
  const U = { yaw: 0, pitch: 0, vy: 0, tYaw: null as number | null, tPitch: 0, drag: null as null | { x: number; y: number; yaw: number; pitch: number; lx: number; lt: number; v: number }, last: 0, px: 0, py: 0 };
  const SQ = { v: 1, vel: 0 }; let touchRegion: string | null = null, touchUntil = 0, partTimer = 0;
  const partEl = $("[data-partlabel]");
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
  let partY = 0;
  function hidePart() { partEl.classList.remove("on"); cur.classList.remove("quiet"); }
  function tapHeart(x: number, y: number) {
    const g = heart?.pick(x, y, 46); if (!g) return;
    SQ.vel -= 2.6; touchRegion = g; touchUntil = performance.now() + 2400; FX.push({ x, y, t: performance.now(), kind: "ring" });
    const [t, d] = PART[g]; partEl.innerHTML = `<b>${t}</b>${d}`; partEl.style.left = `${Math.min(x, innerWidth - 300)}px`; partEl.style.top = `${y}px`; partEl.classList.add("on"); cur.classList.add("quiet"); partY = scrollY;
    clearTimeout(partTimer); partTimer = window.setTimeout(hidePart, 4200);
  }
  $$("[data-orbit]").forEach((el) => {
    let down = { x: 0, y: 0 };
    on(el, "pointerdown", (e: PointerEvent) => { el.setPointerCapture(e.pointerId); down = { x: e.clientX, y: e.clientY }; U.drag = { x: e.clientX, y: e.clientY, yaw: U.yaw, pitch: U.pitch, lx: e.clientX, lt: performance.now(), v: 0 }; U.tYaw = null; el.classList.add("dragging"); });
    on(el, "click", (e: MouseEvent) => { if (Math.hypot(e.clientX - down.x, e.clientY - down.y) < 6) tapHeart(e.clientX, e.clientY); });
    on(el, "pointermove", (e: PointerEvent) => { const d = U.drag; if (!d) return; const now = performance.now(); d.v = (e.clientX - d.lx) / Math.max(1, now - d.lt); d.lx = e.clientX; d.lt = now; U.yaw = d.yaw + (e.clientX - d.x) * 0.009; U.pitch = clamp(d.pitch + (e.clientY - d.y) * 0.006, -1.25, 1.25); U.last = now; });
    const up = () => { if (U.drag) U.vy = clamp(U.drag.v * 7, -5, 5); U.drag = null; el.classList.remove("dragging"); };
    on(el, "pointerup", up); on(el, "pointercancel", up);
  });
  on(window, "pointermove", (e: PointerEvent) => { U.px = (e.clientX / innerWidth - 0.5) * 2; U.py = (e.clientY / innerHeight - 0.5) * 2; }, { passive: true });
  let picked: string | null = null;   // the lead someone chose: it stays chosen while the heart turns to it, until they drag or leave
  $$("[data-lead]").forEach((b) => on(b, "click", () => {
    const L = LEADS12.find((l) => l.name === b.dataset.lead)!, d = frankToWorld(L.frank);
    picked = L.name;
    U.tYaw = Math.atan2(d[0], d[2]) - P.yaw; U.tPitch = Math.asin(clamp(d[1], -1, 1)) - P.pitch; U.vy = 0;
    while (U.tYaw - U.yaw > Math.PI) U.tYaw -= 2 * Math.PI; while (U.tYaw - U.yaw < -Math.PI) U.tYaw += 2 * Math.PI;   // the short way round
  }));

  // ── "Twelve views": what an electrode at your eye would record ──
  const viewcv = $<HTMLCanvasElement>("[data-viewcv]"), whereEl = $("[data-where]"), k2 = $("[data-k2]");
  let nearLead: string | null = null, nearAng = 99, secondLead = "";
  function nearestLead() {
    const e = worldToFrank(cam.viewDir()); let best = "", bd = 9, second = "", sd = 9;
    for (const L of LEADS12) { const a = Math.acos(clamp(v3.dot(e, L.frank), -1, 1)); if (a < bd) { second = best; sd = bd; best = L.name; bd = a; } else if (a < sd) { second = L.name; sd = a; } }
    // V6 and I point almost the same way: once you are there, the lead you chose is the one you are looking from
    const mine = picked && LEADS12.find((l) => l.name === picked), ma = mine ? Math.acos(clamp(v3.dot(e, mine.frank), -1, 1)) : 9;
    if (mine && ma < 0.26) { if (best !== mine.name) second = best; best = mine.name; bd = ma; }
    nearLead = best; nearAng = bd; secondLead = second;
  }
  function drawView() {
    if (!vClean || !clock) return;
    const c = viewcv.getContext("2d")!, w = viewcv.clientWidth, h = viewcv.clientHeight; if (!w) return;
    if (viewcv.width !== Math.round(w * DPR)) { viewcv.width = Math.round(w * DPR); viewcv.height = Math.round(h * DPR); }
    c.setTransform(DPR, 0, 0, DPR, 0, 0); c.clearRect(0, 0, w, h);
    c.strokeStyle = css("--rule"); c.lineWidth = 1; c.beginPath(); c.moveTo(0, h * 0.6 + 0.5); c.lineTo(w, h * 0.6 + 0.5); c.stroke();
    const e = worldToFrank(cam.viewDir()), span = w / PXMS, t1 = S.t, t0 = t1 - span, base = h * 0.6, X = (t: number) => (t - t0) * PXMS;
    const near = nearAng < 0.26 && nearLead ? vClean.lead(nearLead) : null;
    if (near) { c.strokeStyle = css("--ink"); c.lineWidth = 1.4; c.globalAlpha = 0.85; c.beginPath(); for (let t = t0; t <= t1; t += 8) { const i = Math.floor((mod(t, clock.T) / 1000) * vFs) % vClean.n, y = base - near[i] * MV; if (t === t0) c.moveTo(X(t), y); else c.lineTo(X(t), y); } c.stroke(); }
    c.globalAlpha = 1; c.strokeStyle = css("--accent"); c.lineWidth = 2; c.beginPath();
    for (let t = t0; t <= t1; t += 8) { const v = vAt(vClean, t), y = base - (v[0] * e[0] + v[1] * e[1] + v[2] * e[2]) * MV; if (t === t0) c.moveTo(X(t), y); else c.lineTo(X(t), y); }
    c.stroke();
  }

  // ── where recordings come from, orbiting the heart ──
  const glyphs = Object.fromEntries(Object.entries(GLYPHS).map(([k, d]) => [k, new Path2D(d)])) as Record<string, Path2D>;
  const srcItems = $$("[data-srcs] li"); let srcActive = -1;
  let outKey = "";
  const SRC_NAMES: Record<string, string> = { watch: "Watch strip", print: "Hospital printout", photo: "Photo of paper", file: "Scan or file" };
  const satScreen: { i: number; x: number; y: number; size: number }[] = [];
  const satHover = { i: -1, s: [0, 0, 0, 0], v: [0, 0, 0, 0], t0: 0 };
  let overSrcs = false;
  function drawSats(alpha: number, prog: number) {
    if (alpha <= 0.01) return;
    const p = pen(), f = clamp(prog * 4, 0, 3.999), act = Math.floor(f), u = REDUCED ? 1 : f - act, centre = cam.project([0, 0, 0]), R = 4.1;
    const heartR = 1.75 * centre[3], phone = PHONE();
    // where the format being read stands: between the words and the heart
    const spot = phone ? { x: clamp(centre[0] - heartR - 70, 54, W * 0.3), y: centre[1] + 10, size: 92 } : { x: clamp(centre[0] - heartR - 160, W * 0.54, W - 300), y: centre[1], size: clamp(H * 0.19, 120, 170) };
    const comeIn = sstep(0, 0.22, u), draw = sstep(0.02, 0.3, u), scan = clamp((u - 0.22) / 0.36, 0, 1), flow = sstep(0.3, 0.55, u) * (1 - sstep(0.93, 1, u) * 0.6);
    SRC_KEYS.forEach((k, i) => {
      // waiting formats orbit the heart, small; the one being read comes forward to the spot
      const a = P.yaw + 0.6 + (i - f) * (Math.PI / 2) + (REDUCED ? 0 : performance.now() / 9000), pos: V3 = [Math.sin(a) * R, Math.sin(a * 1.3 + i) * 0.8 + 0.6, Math.cos(a) * R], q = cam.project(pos);
      if (isNaN(q[0])) return;
      const oSize = clamp(q[3] * 1.2, 30, 58), edge = oSize * 0.6 + (phone ? 14 : 28);   // the orbit never carries one off the screen
      const ox = clamp(q[0], edge, W - edge), oy = clamp(q[1], edge + (phone ? 56 : 64), H - edge);
      const isAct = i === act, e = isAct ? comeIn : 0, x = lerp(ox, spot.x, e), y = lerp(oy, spot.y, e), size = lerp(oSize, spot.size, e);
      const hov = satHover.i === i, hs = 1 + satHover.s[i] * 0.22, wob = hov ? Math.sin((performance.now() - satHover.t0) / 70) * 0.12 * Math.exp(-(performance.now() - satHover.t0) / 600) : 0;
      const al = alpha * (isAct ? 1 : hov ? 0.95 : i < act ? 0.32 : 0.5);
      drawGlyph(p, glyphs[k], x, y, size * hs, al, hov && !isAct, isAct ? { draw: lerp(1, draw, e > 0.02 ? 1 : 0) || draw, rot: (k === "photo" ? -0.16 * (1 - scan) : 0) + wob, scan: scan > 0 && scan < 1 ? scan : undefined } : { rot: wob });
      satScreen[i] = { i, x, y, size: size * hs };
      if (satHover.s[i] > 0.05) {   // its name, in a small pill under it
        const label = SRC_NAMES[k]; ctx.save(); ctx.globalAlpha = alpha * Math.min(1, satHover.s[i] * 1.6); ctx.font = `600 13px ${css("--ht")}`; const tw = ctx.measureText(label).width, ly = y + (size * hs) / 2 + 16;
        ctx.fillStyle = p.ink; ctx.beginPath(); ctx.roundRect(x - tw / 2 - 11, ly - 13, tw + 22, 26, 13); ctx.fill(); ctx.fillStyle = css("--bg"); ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(label, x, ly + 0.5); ctx.restore();
      }
    });
    // hover: the format under the cursor grows, wobbles and says its name
    const dtH = 1 / 60; let hi = -1;
    if (FINE && overSrcs) { let bd = Infinity; for (const sc of satScreen) { if (!sc) continue; const d = Math.hypot(sc.x - CU.x, sc.y - CU.y); if (d < sc.size * 0.62 + 10 && d < bd) { bd = d; hi = sc.i; } } }
    if (hi !== satHover.i) { satHover.i = hi; satHover.t0 = performance.now(); cur.classList.toggle("hov", hi >= 0); }
    for (let i = 0; i < 4; i++) { const a = -200 * (satHover.s[i] - (i === hi ? 1 : 0)) - 18 * satHover.v[i]; satHover.v[i] += a * dtH; satHover.s[i] += satHover.v[i] * dtH; }
    // its signal leaves it as a live line of the real lead II and runs into the heart
    if (flow > 0.01) {
      const x0 = spot.x + spot.size * 0.55, y0 = spot.y, x1 = centre[0] - heartR * 0.55, y1 = centre[1], n = 90;
      ctx.save(); ctx.globalAlpha = alpha * flow; ctx.strokeStyle = p.accent; ctx.lineWidth = 1.7; ctx.lineJoin = "round"; ctx.beginPath();
      for (let j = 0; j <= n; j++) { const t = j / n, edge = Math.sin(Math.PI * t), x = lerp(x0, x1, t), yy = lerp(y0, y1, t) - sampleAt(II, S.t - (1 - t) * 1400) * 26 * edge; if (j) ctx.lineTo(x, yy); else ctx.moveTo(x, yy); }
      ctx.stroke(); ctx.restore();
    }
    ctx.globalAlpha = 1;
    if (dirtyOutT) { dirtyOutT = false; outKey = ""; }
    if (act !== srcActive) { srcActive = act; srcItems.forEach((li, i) => li.classList.toggle("on", i === act)); }
    // the same line grows in the strip under the words, a quarter for each format, as it is read
    const grow = clamp((act + sstep(0.3, 0.9, u)) / 4, 0.02, 1), key = grow.toFixed(3) + themeName(); if (key !== outKey) { outKey = key; drawOut(grow); }
  }

  const ocv = $<HTMLCanvasElement>("[data-ocv]"); let dirtyOut = true;
  function drawOut(grow: number) {
    if (!clock) return; const c = ocv.getContext("2d")!, w = ocv.clientWidth, h = ocv.clientHeight; if (!w) return;
    ocv.width = Math.round(w * DPR); ocv.height = Math.round(h * DPR); c.setTransform(DPR, 0, 0, DPR, 0, 0); c.clearRect(0, 0, w, h);
    const k = w / clock.T, mm = k * 40;                                         // 25 mm/s: the whole 10 s fits the strip
    c.lineWidth = 1; c.strokeStyle = css("--gmin"); c.beginPath(); for (let x = 0; x <= w; x += mm / 5 * 5 / 5) { c.moveTo(Math.round(x) + 0.5, 0); c.lineTo(Math.round(x) + 0.5, h); } c.stroke();
    c.strokeStyle = css("--gmaj"); c.beginPath(); for (let x = 0; x <= w; x += mm * 5 / 5 * 5) { c.moveTo(Math.round(x) + 0.5, 0); c.lineTo(Math.round(x) + 0.5, h); } for (let y = 0; y <= h; y += mm) { c.moveTo(0, Math.round(y) + 0.5); c.lineTo(w, Math.round(y) + 0.5); } c.stroke();
    const end = clock.T * grow, base = h * 0.58, mv = k * 400;
    c.strokeStyle = css("--ink"); c.lineWidth = 1.5; c.lineJoin = "round"; c.beginPath(); for (let t = 0; t <= end; t += 4) { const y = base - sampleAt(II, t) * mv; if (t) c.lineTo(t * k, y); else c.moveTo(0, y); } c.stroke();
    c.fillStyle = css("--accent"); c.beginPath(); c.arc(end * k, base - sampleAt(II, end) * mv, 4, 0, 7); c.fill();
  }

  // ── the 71 findings, circling the heart; they drift away from the cursor and settle back ──
  type Star = { name: string; p: string; cls: "l" | "c" | "u"; pos: V3 };
  let stars: Star[] = [], starScreen: { s: Star; x: number; y: number }[] = [], starSpin = 0;
  function buildStars() {
    if (!rec) return; const shells: [Star["cls"], typeof rec.calls.likely, number][] = [["l", rec.calls.likely, 2.3], ["c", rec.calls.cant, 3.0], ["u", rec.calls.unlikely, 3.7]];
    stars = []; for (const [cls, list, r] of shells) list.forEach((f, i) => { const n = list.length, y = n === 1 ? 0 : 1 - (2 * (i + 0.5)) / n, rr = Math.sqrt(1 - y * y), th = i * 2.39996 + (cls === "c" ? 1 : cls === "u" ? 2 : 0); stars.push({ name: f.name, p: f.p, cls, pos: [Math.cos(th) * rr * r, y * r * 0.62, Math.sin(th) * rr * r] }); });
    $("[data-counts]").innerHTML = (["l", "c", "u"] as const).map((c) => { const n = c === "l" ? rec!.calls.likely.length : c === "c" ? rec!.calls.cant.length : rec!.calls.unlikely.length; const name = c === "l" ? "Likely" : c === "c" ? "Can’t tell" : "Unlikely"; return `<dt>${n}</dt><dd><i class="${c}"></i>${name}</dd>`; }).join("");
  }
  let noise = 0, noiseT = 0;
  // The findings explain themselves before you hover: each answer is an orbit, labelled; the two likely ones carry
  // their names. Near the cursor the closest finding is pulled in like a magnet, grows and says what it is, while
  // its neighbours ease aside to make room (no chasing tiny targets).
  let overStars = false;
  function drawStars(alpha: number, dt: number) {
    starScreen = []; if (alpha <= 0.01) { if (tipOn) { tip.classList.remove("on"); tipOn = false; } return; }
    starSpin += dt * (REDUCED ? 0 : 0.05); const c = ctx, ink = css("--ink"), ink3 = css("--ink3"), acc = css("--accent"), cs = Math.cos(starSpin), sn = Math.sin(starSpin), centre = cam.project([0, 0, 0]);
    const font = `600 12px ${css("--hm")}`, a0 = alpha * (1 - 0.8 * noise);
    // the three orbits, faint, each named once where it is nearest you
    const SHELLS: [Star["cls"], number, string][] = [["l", 2.3, `likely · ${rec!.calls.likely.length}`], ["c", 3.0, `can’t tell · ${rec!.calls.cant.length}`], ["u", 3.7, `unlikely · ${rec!.calls.unlikely.length}`]];
    for (const [cls, r, label] of SHELLS) {
      c.globalAlpha = a0 * 0.35; c.strokeStyle = cls === "l" ? acc : ink; c.lineWidth = 1; c.setLineDash([2, 6]); c.beginPath();
      let lx = 0, ly = -1e9;
      for (let k = 0; k <= 72; k++) { const th = (k / 72) * Math.PI * 2, q = cam.project([Math.cos(th) * r, 0, Math.sin(th) * r]); if (isNaN(q[0])) continue; if (k) c.lineTo(q[0], q[1]); else c.moveTo(q[0], q[1]); if (q[1] > ly) { lx = q[0]; ly = q[1]; } }
      c.stroke(); c.setLineDash([]); if (W <= 860) continue;   // on a small screen the rings are too close to name, and the counts stand right below
      c.globalAlpha = a0 * 0.85; c.fillStyle = cls === "l" ? css("--accent-ink") : ink3; c.font = font; c.textAlign = "center"; c.textBaseline = "top"; c.fillText(label, lx, ly + 6);   // named at the point nearest you
    }
    // project every finding, then find the one nearest the cursor
    const pts: { s: Star; q: number[] }[] = [];
    for (const st of stars) { const q = cam.project([st.pos[0] * cs - st.pos[2] * sn, st.pos[1], st.pos[0] * sn + st.pos[2] * cs]); if (!isNaN(q[0])) pts.push({ s: st, q: [...q] }); }
    let mag: (typeof pts)[number] | null = null, md = 64;
    const touchOn = !FINE && performance.now() - tapStar.t < 3500, px = touchOn ? tapStar.x : CU.x, py = touchOn ? tapStar.y : CU.y;
    if (((FINE && overStars) || touchOn) && noise < 0.5) { md = touchOn ? 80 : md; for (const it of pts) { const d = Math.hypot(it.q[0] - px, it.q[1] - py); if (d < md) { md = d; mag = it; } } }
    for (const it of pts) {
      const st = it.s, q = it.q, o = (st as Star & { o?: number[] }).o ?? ((st as Star & { o?: number[] }).o = [0, 0, 0, 0, 0]);   // x, y, vx, vy, grow
      const dx = q[0] - px, dy = q[1] - py, dd = Math.hypot(dx, dy) || 1;
      let tx = 0, ty = 0;
      if (it === mag) { tx = -dx * 0.4; ty = -dy * 0.4; }                                                    // pulled toward you
      else if (mag && dd < 90) { const k = (90 - dd) * 0.22; tx = (dx / dd) * k; ty = (dy / dd) * k; }        // neighbours make room
      for (const [i2, tgt] of [[0, tx], [1, ty]] as const) { const a = -110 * (o[i2] - tgt) - 15 * o[i2 + 2]; o[i2 + 2] += a * dt; o[i2] += o[i2 + 2] * dt; }
      o[4] = lerp(o[4], it === mag ? 1 : 0, 1 - Math.exp(-dt * 12));
      const x = q[0] + o[0], y = q[1] + o[1], depth = q[2] - centre[2];
      const a = a0 * (0.35 + 0.65 * clamp(0.5 - depth / 9, 0, 1)) * (1 + 0.6 * o[4]), r = (st.cls === "l" ? 5.5 : st.cls === "c" ? 4.6 : 3.8) * clamp(q[3] / (cam.h / 14), 0.6, 1.4) * (1 + 0.8 * o[4]);
      c.globalAlpha = Math.min(1, a); c.lineWidth = 1.3; c.strokeStyle = ink;
      if (st.cls === "l") { c.fillStyle = acc; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
      else if (st.cls === "c") { c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke(); c.fillStyle = ink; c.beginPath(); c.arc(x, y, r, Math.PI / 2, Math.PI * 1.5); c.fill(); }
      else { c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke(); }
      // the likely findings always say what they are
      if (st.cls === "l" && it !== mag) { c.globalAlpha = a0 * 0.95; c.fillStyle = ink; c.font = `500 12.5px ${css("--ht")}`; c.textBaseline = "middle"; const say = `${st.name} ${st.p}`, over = x + r + 7 + c.measureText(say).width > W - 12; c.textAlign = over ? "right" : "left"; c.fillText(say, over ? x - r - 7 : x + r + 7, y); }
      starScreen.push({ s: st, x, y });
      it.q[0] = x; it.q[1] = y;
    }
    c.globalAlpha = 1;
    if (mag) { tip.textContent = `${mag.s.name} · ${mag.s.cls === "l" ? "likely" : mag.s.cls === "c" ? "can’t tell" : "unlikely"} · ${mag.s.p}`; tip.style.left = `${mag.q[0]}px`; tip.style.top = `${mag.q[1] - 8}px`; if (!tipOn) { tip.classList.add("on"); tipOn = true; } }
    else if (tipOn) { tip.classList.remove("on"); tipOn = false; }
  }
  const tip = $("[data-tip]"); let tipOn = false;
  const tapStar = { x: 0, y: 0, t: -1e9 };
  // the formats: hover to meet them, click (or tap) one to go to its moment in the walkthrough
  { const hit = $("[data-srcshit]");
    on(hit, "pointerenter", () => { overSrcs = true; }); on(hit, "pointerleave", () => { overSrcs = false; satHover.i = -1; cur.classList.remove("hov"); });
    on(hit, "click", (e: MouseEvent) => {
      let pick = satHover.i; if (pick < 0) { let bd = 70; for (const sc of satScreen) { if (!sc) continue; const d = Math.hypot(sc.x - e.clientX, sc.y - e.clientY); if (d < bd) { bd = d; pick = sc.i; } } }
      const s = G.secs.find((q) => q.id === "sources"); if (pick < 0 || !s) return;
      const y = s.y + (s.h - innerHeight) * ((pick + 0.6) / 4);
      if (REDUCED || !FINE) window.scrollTo({ top: y, behavior: REDUCED ? "auto" : "smooth" }); else { SC.cur = scrollY; SC.target = y; SC.active = true; }
    }); }
  on($("[data-starshit]"), "pointerenter", () => { overStars = true; });
  on($("[data-starshit]"), "pointerdown", (e: PointerEvent) => { tapStar.x = e.clientX; tapStar.y = e.clientY; tapStar.t = performance.now(); });
  on($("[data-starshit]"), "pointerleave", () => { overStars = false; });
  on($("[data-noise]"), "click", () => { noiseT = noiseT ? 0 : 1; $("[data-noise]").textContent = noiseT ? "Back to the clean recording" : "Add heavy noise to this recording"; $("[data-refusal]").hidden = !noiseT; });

  // ── CardioBot preview: tap a part of the beat; answers use the app's own explanations and this reading's numbers ──
  const askcv = $<HTMLCanvasElement>("[data-askcv]"), hots = $("[data-hots]"), chat = $("[data-chat]"); let askPart: string | null = null, typing = 0;
  const ANSWERS = (): Record<string, [string, string]> => {
    const M = rec!.m, sr = rec!.calls.likely.find((c) => c.code === "SR")?.p ?? "", n = (s: string) => `<span class="num">${s}</span>`;
    return {
      pr: ["What’s this small first bump?", `The top chambers squeeze (the small first bump), then a short pause while the signal waits in the middle of the heart. Here that takes ${n(`PR ${M.pr} ± ${M.unc.pr} ms`)}: how long the signal takes to pass from the upper to the lower chambers.`],
      qrs: ["Why is this one so tall?", `The bottom chambers squeeze, the main pump (the tall spike). Here it lasts ${n(`QRS ${M.qrs} ± ${M.unc.qrs} ms`)}, and the heart’s electrical axis points at ${n(`${M.axis}°`)}.`],
      stt: ["And the wide bump after it?", `The bottom chambers hold their squeeze, then relax and recharge (the wide bump). From the start of the spike to the end of this bump: ${n(`QT ${M.qt} ± ${M.unc.qt} ms`)}, or ${n(`${M.qtcf} ms`)} corrected for heart rate (Fridericia).`],
      rhythm: ["Is this rhythm normal?", `Each beat starts in the heart’s natural pacemaker, the way it should: sinus rhythm, likely, ${n(sr)}. No abnormality was seen in this recording. It describes this one ECG; it can’t rule out every heart problem.`],
    };
  };
  const HL: Record<string, string> = { pr: "ra", qrs: "lv", stt: "rv", rhythm: "ra" };
  function chips(except: string | null) { return `<div class="chips">${Object.entries(ANSWERS()).filter(([k]) => k !== except).map(([k, [qq]]) => `<button data-ask="${k}">${qq}</button>`).join("")}</div>`; }
  function ask(part: string) {
    if (!rec) return; askPart = part; dirtyAsk = true; const [q, a] = ANSWERS()[part];
    chat.innerHTML = `<p class="q">${q}</p><p class="a" data-a></p><p class="src">From this reading’s measurements and calls, in CardioSense’s own words.</p>${chips(part)}`;
    const target = chat.querySelector("[data-a]") as HTMLElement, plain = a.replace(/<[^>]+>/g, "");
    if (REDUCED) { target.innerHTML = a; return; }
    const id = ++typing, t0 = performance.now();
    const step = () => { if (id !== typing || !alive) return; const k = Math.min(plain.length, Math.floor(((performance.now() - t0) / 1000) * 110)); target.textContent = plain.slice(0, k); if (k < plain.length) requestAnimationFrame(step); else target.innerHTML = a; };
    requestAnimationFrame(step);
  }
  on(chat, "click", (e: MouseEvent) => { const b = (e.target as Element).closest("[data-ask]") as HTMLElement | null; if (b) ask(b.dataset.ask!); });
  function drawAsk() {
    if (!rec || !clock) return; const c = askcv.getContext("2d")!, w = askcv.clientWidth, h = askcv.clientHeight; if (!w) return;
    askcv.width = Math.round(w * DPR); askcv.height = Math.round(h * DPR); c.setTransform(DPR, 0, 0, DPR, 0, 0); c.clearRect(0, 0, w, h);
    const B = clock.B, r = clock.R[3], a = r + B.p_on - 120, b = r + B.t_off + 160, k = w / (b - a), X = (t: number) => (t - a) * k, mv = k * 400, base = h * 0.66;   // 25:10 kept
    c.strokeStyle = css("--accent"); c.globalAlpha = 0.12; c.lineWidth = 1; c.beginPath(); for (let x = 0; x <= w; x += k * 40) { c.moveTo(x, 0); c.lineTo(x, h); } for (let y = base % (k * 40); y <= h; y += k * 40) { c.moveTo(0, y); c.lineTo(w, y); } c.stroke(); c.globalAlpha = 1;
    c.strokeStyle = css("--ink"); c.lineWidth = 2.2; c.lineJoin = "round"; c.beginPath(); for (let t = a; t <= b; t += 2) { const y = base - sampleAt(II, t) * mv; if (t === a) c.moveTo(X(t), y); else c.lineTo(X(t), y); } c.stroke();
    const parts: [string, string, number, number][] = [["pr", "P and PR", B.p_on, B.qrs_on], ["qrs", "QRS", B.qrs_on, B.qrs_off], ["stt", "ST and T", B.qrs_off, B.t_off]];
    hots.innerHTML = parts.map(([p, lab, s, e]) => `<button data-part="${p}" aria-label="Ask about ${lab}" style="left:${(X(r + s) / w) * 100}%;width:${((X(r + e) - X(r + s)) / w) * 100}%"${askPart === p ? ' class="on"' : ""}><span>${lab}</span></button>`).join("");
    dirtyAsk = false;
  }
  on(hots, "click", (e: MouseEvent) => { const b = (e.target as Element).closest("[data-part]") as HTMLElement | null; if (b) ask(b.dataset.part!); });

  // ── reveal once; header, rail ──
  const io = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); setTimeout(() => { if (alive) headingsMeasure(); }, 1300); } }, { threshold: 0, rootMargin: "0px 0px -22% 0px" });   // reveal as a chapter enters, however tall it is
  $$(".sec").forEach((s) => io.observe(s)); offs.push(() => io.disconnect());
  const top = $("[data-top]"), rail = $("[data-rail]"), needle = $("[data-needle]");
  const intent = scrollIntent();
  let lastY = 0, topSolid: boolean | null = null, topAway: boolean | null = null, railShow: boolean | null = null, railCur = "", needleX = -1;
  function chrome(cur: string) {
    const y = scrollY, dy = y - lastY; lastY = y;
    const solid = y > 30; if (solid !== topSolid) { topSolid = solid; top.classList.toggle("solid", solid); }
    const dir = dy ? intent() : 0, away = y < G.heroH * 0.7 ? false : dir > 0 ? true : dir < 0 ? false : topAway ?? false; if (away !== topAway) { topAway = away; top.classList.toggle("away", away); }
    const show = y > G.heroH * 0.6 && y < G.docH - innerHeight * 1.4; if (show !== railShow) { railShow = show; rail.classList.toggle("show", show); }
    if (cur !== railCur) { railCur = cur; rail.querySelectorAll("a").forEach((a) => a.setAttribute("aria-current", String(a.getAttribute("href") === "#" + cur))); const a = rail.querySelector(`a[href="#${cur}"]`) as HTMLElement | null; if (a) { const x = a.offsetLeft + a.offsetWidth / 2 - 9 - 22; if (x !== needleX) { needleX = x; needle.style.transform = `translateX(${x}px)`; } } }
  }

  // ── smooth wheel scroll; keyboard, touch and the scrollbar stay native ──
  const SC = { target: 0, cur: 0, active: false, ours: false };
  if (!REDUCED && FINE) {
    on(window, "wheel", (e: WheelEvent) => { if (e.ctrlKey || booting) return; e.preventDefault(); const d = e.deltaMode === 1 ? e.deltaY * 40 : e.deltaMode === 2 ? e.deltaY * innerHeight : e.deltaY; if (!SC.active) { SC.cur = scrollY; SC.target = scrollY; } SC.target = clamp(SC.target + d, 0, document.documentElement.scrollHeight - innerHeight); SC.active = true; }, { passive: false });
    on(window, "scroll", () => { if (!SC.ours) SC.cur = SC.target = scrollY; SC.ours = false; }, { passive: true });
  }
  function smooth(dt: number) { if (!SC.active) return; SC.cur = lerp(SC.cur, SC.target, 1 - Math.exp(-dt * 8.5)); if (Math.abs(SC.target - SC.cur) < 0.4) { SC.cur = SC.target; SC.active = false; } SC.ours = true; window.scrollTo(0, SC.cur); }
  on(root, "click", (e: MouseEvent) => { const a = (e.target as Element).closest('a[href^="#"]'); if (!a) return; const el = document.getElementById(a.getAttribute("href")!.slice(1)); if (!el) return; e.preventDefault(); const y = el.getBoundingClientRect().top + scrollY; if (REDUCED || !FINE) window.scrollTo({ top: y, behavior: REDUCED ? "auto" : "smooth" }); else { SC.cur = scrollY; SC.target = clamp(y, 0, document.documentElement.scrollHeight - innerHeight); SC.active = true; } });

  // ── cursor: a ring; a word when the thing under it can do something ──
  const cur = $("[data-cur]"), curLab = $("[data-curlab]"), curDot = $("[data-curdot]"); const CU = { x: -100, y: -100, rx: -100, ry: -100, lab: "", mode: "" };
  if (FINE && !REDUCED) {
    // the ring replaces the system cursor (system/cursor.css), and an exact dot shows where a click lands
    html.classList.add("pc-on"); offs.push(() => html.classList.remove("pc-on"));
    on(window, "pointermove", (e: PointerEvent) => {
      CU.x = e.clientX; CU.y = e.clientY; cur.classList.add("on"); curDot.classList.add("on");
      curDot.style.transform = `translate3d(${e.clientX}px,${e.clientY}px,0)`;
      const t = e.target as Element, labEl = t.closest?.("[data-cursor]") as HTMLElement | null, hov = t.closest?.("a,button");
      const lab = labEl && !hov && !booting ? labEl.dataset.cursor! : "", mode = lab ? "lab" : hov ? "hov" : "";
      if (lab !== CU.lab) { CU.lab = lab; curLab.textContent = lab; }
      if (mode !== CU.mode) { cur.classList.toggle("lab", mode === "lab"); cur.classList.toggle("hov", mode === "hov"); curDot.dataset.mode = mode === "hov" ? "hov" : ""; CU.mode = mode; }
      root.querySelectorAll<HTMLElement>("[data-magnet]").forEach((m) => { const r = m.getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2), near = Math.hypot(dx, dy) < Math.max(r.width, r.height) * 0.9; m.style.setProperty("--mx", near ? `${clamp(dx * 0.18, -8, 8).toFixed(1)}px` : "0px"); m.style.setProperty("--my", near ? `${clamp(dy * 0.25, -6, 6).toFixed(1)}px` : "0px"); });
    }, { passive: true });
    on(document, "pointerleave", () => { cur.classList.remove("on"); curDot.classList.remove("on"); });
    on(window, "pointerdown", () => cur.classList.add("down")); on(window, "pointerup", () => cur.classList.remove("down"));
  }
  if (FINE && !REDUCED) {
    on(window, "pointermove", (e: PointerEvent) => { TRAIL.push({ x: e.clientX, y: e.clientY, t: performance.now() }); if (TRAIL.length > 90) TRAIL.shift(); }, { passive: true });
    on(window, "pointerdown", (e: PointerEvent) => { const t = e.target as Element; if (t.closest?.("[data-orbit],[data-ribbon],input")) return; FX.push({ x: e.clientX, y: e.clientY, t: performance.now(), kind: "beat" }); });
  }
  function moveCursor(dt: number) { if (!FINE || REDUCED) return; const k = 1 - Math.exp(-dt * 24); CU.rx = lerp(CU.rx, CU.x, k); CU.ry = lerp(CU.ry, CU.y, k); cur.style.transform = `translate3d(${CU.rx.toFixed(1)}px,${CU.ry.toFixed(1)}px,0)`; }

  // ── the opening film, in the same world ──
  // Someone walks home along the line the pen draws. A flutter: their heart, seen through the rings, flickers. They
  // check their watch; it records thirty seconds of the recording's real lead I. They open it, and the camera flies
  // from the wrist round to the front of their chest, into the heart, which is where the page begins.
  const boot = $("[data-boot]"), watch = $("[data-watch]"), say = $("[data-say]"), timeEl = $("[data-time]"), bar = $("[data-bootbar]");
  const wctx = $<HTMLCanvasElement>("[data-wcv]").getContext("2d")!, wmsg = $("[data-wmsg]"), wsec = $("[data-wsec]"), wopen = $("[data-wopen]");
  const SH = 0.85;                                                     // the heart's size inside the body
  const toFig = (p: V3): V3 => [p[2], p[1], -p[0]];                    // heart axes → the walker's (front is +x, their left is -z)
  let skipEarly = false;   // a skip pressed before the film could start is honoured when it would have started
  const B0 = { t0: 0, done: true, lineI: -1, finish: () => { skipEarly = true; } };
  const LINES: [number, string][] = [[0, "Walking home."], [3100, "A flutter in the chest."], [4300, "Is that normal?"], [5800, "Thirty seconds on the watch."], [7700, "Then, a closer look."]];
  const END = 10100, heroDist = () => (PHONE() ? 15 : 11.5);
  function bootFrame(t: number, b: Beat) {
    const p = pen(); ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.clearRect(0, 0, W, H);
    const walkU = clamp(t / 3200, 0, 1), ease = 1 - (1 - walkU) ** 2.3, figX = lerp(-30, 0, ease);
    const fp = { x: figX, phase: (Math.min(t, 3200) / 1000) * Math.PI * 2 * 0.85 * (1 - walkU * 0.25), settle: sstep(3000, 3400, t), chest: sstep(3200, 3600, t) * (1 - sstep(4100, 4450, t)), raise: sstep(4300, 4900, t), look: sstep(4300, 4900, t) };
    fp.phase = lerp(fp.phase, Math.round(fp.phase / Math.PI) * Math.PI, fp.settle);
    const g = figureGeometry(fp), heartAt = g.chest;
    // camera: follow the walk, lean in at the flutter, push in on the wrist, then fly into the chest
    const camX = lerp(-16, 0, ease), push = sstep(3200, 4300, t), wristU = sstep(4900, 5800, t), dive = sstep(8300, 9900, t);
    let target: V3 = v3.add(v3.mul([camX, 21, 0], 1 - push * 0.5), v3.mul([figX, 27, 0], push * 0.5));
    let dist = lerp(112, 80, push), theta = 0;
    if (wristU > 0) { target = v3.add(v3.mul(target, 1 - wristU), v3.mul(g.wrist, wristU)); dist = lerp(dist, 9, wristU * wristU); }
    if (dive > 0) { const e = dive * dive * (3 - 2 * dive); target = v3.add(v3.mul(g.wrist, 1 - e), v3.mul(heartAt, e)); dist = lerp(9, heroDist() * SH, e); theta = e * (Math.PI / 2); }
    const pb = 0.3 * dive * dive * (3 - 2 * dive);                    // rise a little as we dive, so the slices show their colour
    cam.target = target; cam.eye = v3.add(target, [Math.sin(theta) * Math.cos(pb) * dist, Math.sin(pb) * dist + (1 - dive) * 1.5, Math.cos(theta) * Math.cos(pb) * dist]); cam.up = [0, 1, 0]; cam.cx = 0.5; cam.cy = lerp(0.6, 0.5, dive); cam.w = W; cam.h = H; cam.update();
    // the ground the pen draws, with the flutter running through it
    const fl = sstep(3050, 3250, t) * (1 - sstep(3900, 4400, t)), drawn = lerp(-80, 80, clamp(t / 2800, 0, 1));
    ctx.strokeStyle = p.ink; ctx.lineWidth = 1.4; ctx.globalAlpha = 1 - dive; ctx.beginPath(); let first = true;
    for (let x = -80; x <= drawn; x += 0.6) { const d = x - figX - 6, y = fl > 0 && d > -10 && d < 22 ? Math.exp(-((d - 5) ** 2) / 40) * fl * (Math.sin(d * 3.1) * 2.2 + Math.sin(d * 7.3) * 0.9) : 0; const q = cam.project([x, y, 0]); if (isNaN(q[0])) continue; if (first) { ctx.moveTo(q[0], q[1]); first = false; } else ctx.lineTo(q[0], q[1]); }
    ctx.stroke(); ctx.globalAlpha = 1;
    // the person: quiet while the watch is up, then passed through as the camera flies into the chest
    const figA = t < 8300 ? 1 - 0.88 * sstep(5300, 5800, t) : lerp(0.12, 0.6, sstep(0, 0.2, dive)) * (1 - sstep(0.35, 0.85, dive));
    drawFigure(p, cam, g, figA);
    // their heart, seen through them; at the flutter it flickers (an illustration of a felt flutter, not a recording)
    const flick = fl > 0 ? Math.abs(Math.sin(t * 0.021) * Math.sin(t * 0.0137)) * fl : 0;
    const bb: Beat = flick > 0 ? { ...b, act: { ...b.act, lv: Math.max(b.act.lv, flick), rv: Math.max(b.act.rv, flick * 0.8), ra: Math.max(b.act.ra, flick * 0.6) } } : b;
    heart!.draw(p, cam, bb, { at: heartAt, scale: SH, alpha: t < 8300 ? 0.6 - 0.48 * sstep(5300, 5800, t) : lerp(0.3, 1, dive), map: toFig, fill: t < 8300 ? 0.8 : lerp(0.5, 1, dive) }, Q.detail);
  }
  function bootUI(t: number) {
    bar.style.transform = `scaleX(${clamp(t / END, 0, 1).toFixed(3)})`;
    const li = LINES.reduce((a, [at], i) => (t >= at ? i : a), 0);
    if (li !== B0.lineI) { const first = B0.lineI < 0; B0.lineI = li; say.classList.add("gone"); setTimeout(() => { say.textContent = LINES[li][1]; say.classList.remove("gone"); }, first ? 0 : 300); }
    if (t > 9300) say.classList.add("gone"); timeEl.classList.toggle("gone", t > 4900);
    // the watch grows out of the wrist, records, is tapped, then shrinks away as the camera dives
    const ww = Math.min(250, W * 0.62), sc = ww / 250, cy = H / 2 - (300 * sc) / 2 + 20, inU = sstep(5300, 5900, t), outU = sstep(8250, 8650, t), z = lerp(0.12, 1, inU) * lerp(1, 0.4, outU);
    watch.style.opacity = String(inU * (1 - outU));
    watch.style.transform = `translate(${W / 2 - 125 * sc * z}px,${cy + (300 * sc * (1 - z)) / 2}px) scale(${sc * z})`;
    const rc = clamp((t - 6100) / 1500, 0, 1);
    if (t > 6100 && t < 8700) {
      const c = wctx, w = 420, h = 200; c.clearRect(0, 0, w, h); c.strokeStyle = "#ece6dc"; c.lineWidth = 3; c.lineJoin = "round"; c.beginPath();
      const end = 1200 + rc * 5000; for (let x = 0; x <= w * Math.min(1, rc * 1.7); x += 2) { const tt = end - 3000 + (x / w) * 3000, y = h * 0.6 - sampleAt(LI, tt) * 200; if (x) c.lineTo(x, y); else c.moveTo(x, y); } c.stroke();
      wsec.textContent = `${Math.round(rc * 30)} s`; wmsg.textContent = rc < 1 ? "Recording lead I. Keep still. (Shown sped up.)" : "Done: 30 seconds recorded.";
    }
    wopen.style.opacity = String(sstep(7600, 7800, t)); wopen.classList.toggle("pressed", t > 8050 && t < 8200);
  }
  function runBoot() {
    if (!rec || !heart) return;
    booting = true; B0.done = false; B0.lineI = -1; root.classList.add("booting"); boot.hidden = false; boot.style.opacity = "1"; html.style.overflow = "hidden"; window.scrollTo(0, 0);
    watch.style.opacity = "0"; wopen.style.opacity = "0"; timeEl.classList.remove("gone"); B0.t0 = performance.now();
    B0.finish = () => {
      if (B0.done) return; B0.done = true; booting = false; html.style.overflow = "";
      root.classList.remove("booting"); root.querySelectorAll(".hero .rv").forEach((el) => el.classList.add("in"));
      introFrom = { ...P, hx: 0.5, hy: 0.5, dist: heroDist(), yaw: 0, pitch: 0.3, heart: 1, loop: 0, axes: 0, sats: 0, stars: 0, ribbon: 0 }; intro = REDUCED ? 0 : 1;
      boot.animate([{ opacity: 1 }, { opacity: 0 }], { duration: REDUCED ? 0 : 400, fill: "forwards" }).onfinish = () => { boot.hidden = true; };
      measure();
    };
    if (REDUCED) storyboard();
    else if (skipEarly) { skipEarly = false; B0.finish(); }
  }
  /** Reduced motion: the same story as four still frames of the same world. */
  function storyboard() {
    boot.hidden = true;
    const wrap = document.createElement("div"); wrap.className = "story"; wrap.setAttribute("role", "dialog"); wrap.setAttribute("aria-label", "The story, in four frames");
    const caps = ["Walking home, on a normal Tuesday.", "A flutter in the chest.", "Thirty seconds recorded on the watch.", "Then a closer look: the shape this heartbeat draws."];
    wrap.innerHTML = `<div><ol>${caps.map((c) => `<li><canvas></canvas><p>${c}</p></li>`).join("")}</ol><button class="btn go" data-go>Continue to the page</button></div>`;
    root.appendChild(wrap);
    const b = clock!.beatAt(clock!.R[2] + 120);
    Array.from(wrap.querySelectorAll("canvas")).forEach((cc, i) => {
      const w = cc.clientWidth || 280, h = cc.clientHeight || 210; cc.width = w * 2; cc.height = h * 2; const c2 = cc.getContext("2d")!; c2.scale(2, 2);
      const cm = new Camera(); cm.w = w; cm.h = h; const p = penFor(c2, 2);
      if (i < 3) {
        const g = figureGeometry({ x: 0, phase: i === 0 ? 0.9 : Math.PI, settle: i === 0 ? 0 : 1, chest: i === 1 ? 1 : 0, raise: i === 2 ? 1 : 0, look: i === 2 ? 1 : 0 });
        cm.target = i === 2 ? [2, 26, 0] : [0, 21, 0]; cm.eye = v3.add(cm.target, [0, 1, i === 2 ? 52 : 92]); cm.update();
        c2.strokeStyle = p.ink; c2.lineWidth = 1.2; c2.beginPath(); const a = cm.project([-40, 0, 0]), bb = cm.project([40, 0, 0]); c2.moveTo(a[0], a[1]); c2.lineTo(bb[0], bb[1]); c2.stroke();
        drawFigure(p, cm, g, 1); heart!.draw(p, cm, i === 1 ? { ...b, act: { ...b.act, lv: 1, rv: 0.8 } } : b, { at: g.chest, scale: SH, alpha: 0.7, map: toFig });
      } else { cm.eye = [Math.sin(-0.45) * 8.5, 2.6, Math.cos(-0.45) * 8.5]; cm.update(); heart!.draw(p, cm, b, { at: [0, 0, 0], scale: 1, alpha: 1 }); drawLoop(p, cm, vClean!, vFs, clock!.R[2] + clock!.B.p_on, clock!.R[2] + clock!.B.t_off, clock!.R[2] + clock!.B.p_on, { at: [0, 0, 0], scale: 1, alpha: 1 }); }
    });
    const go = wrap.querySelector("[data-go]") as HTMLElement; go.focus();
    on(go, "click", () => { wrap.remove(); B0.finish(); });
  }
  on($("[data-skip]"), "click", () => B0.finish());
  on(window, "keydown", (e: KeyboardEvent) => { if (booting && !REDUCED && e.key === "Escape") B0.finish(); });
  on(window, "wheel", () => { if (booting && !REDUCED) B0.finish(); }, { passive: true });
  on(window, "touchmove", () => { if (booting && !REDUCED) B0.finish(); }, { passive: true });
  on($("[data-replay]"), "click", () => { window.scrollTo(0, 0); SC.active = false; runBoot(); });

  // ── sound: off until asked for; lub on the recording's own R peak, dub at the end of its T wave ──
  let voice: HeartVoice | null = null, fluttered = 0;
  const loudness = (now: number) => (booting ? lerp(0.35, 1, sstep(8300, 9900, now - B0.t0)) * (1 - 0.75 * sstep(4900, 5800, now - B0.t0) * (1 - sstep(8300, 8900, now - B0.t0))) : lerp(0.3, 1, clamp(1.35 - P.dist / 26, 0, 1)));
  const soundBtns = $$("[data-sound]"); if (!canSound()) soundBtns.forEach((b) => { b.hidden = true; });
  const setSound = (on: boolean) => { if (!on) { voice?.close(); voice = null; } else { voice = createHeartVoice(); voice?.resume(); } soundBtns.forEach((b) => { b.setAttribute("aria-pressed", String(!!voice)); }); };
  soundBtns.forEach((b) => on(b, "click", () => {
    setSound(!voice);
    if (voice && REDUCED && clock) { const s2 = clock.B.t_off / 1000, first = clock.R[0]; for (const r of clock.R) voice.beat({ s2, delay: (r - first) / 1000 }); const mine = voice; window.setTimeout(() => { if (alive && voice === mine) setSound(false); }, clock.T); }
  }));
  offs.push(() => voice?.close());
  on(document, "visibilitychange", () => { if (document.hidden && voice) setSound(false); });

  // ── one loop ──
  let last = performance.now(), lastBeat = -1;
  const report = (e: unknown) => { if (!(report as unknown as { n?: number }).n) { (report as unknown as { n: number }).n = 1; console.error(e); } };
  const secProg = (id: string) => { const s = G.secs.find((q) => q.id === id); return s ? clamp((scrollY - s.y) / Math.max(1, s.h - innerHeight), 0, 1) : 0; };
  function frame(now: number) {
    if (!alive) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    // keep it smooth on slow graphics: lower the canvas resolution, then the line detail, if frames run long
    Q.n++; Q.acc += dt; if (Q.n >= 90) { const avg = (Q.acc / Q.n) * 1000; Q.n = 0; Q.acc = 0; if (avg > 21) { if (Q.scale > 1.01) { Q.scale = Math.max(1, Q.scale * 0.8); sizeWorld(); } else if (Q.detail > 0.6) Q.detail = 0.6; } }
    try { smooth(dt); moveCursor(dt); } catch (e) { report(e); }
    if (clock && rec && heart && vClean && G.ok) {
      if (S.playing) S.t += dt * 1000;
      if (S.snapTo != null && !drag) { const a = -180 * (S.t - S.snapTo) - 26 * S.vel; S.vel += a * dt; S.t += S.vel * dt; if (Math.abs(S.t - S.snapTo) < 0.2 && Math.abs(S.vel) < 0.5) { S.t = S.snapTo; S.vel = 0; } }
      const bLive = clock.beatAt(S.t), ht = heartTime(), b = S.held ? clock.beatAt(ht) : bLive;
      const n = Math.floor(S.t / clock.T) * clock.R.length + bLive.beatIdx;
      if (n !== lastBeat && bLive.d1 < 60 && S.playing) {
        lastBeat = n;
        if (voice) voice.beat({ s2: Math.max(0.12, (clock.B.t_off - bLive.d1) / 1000), level: loudness(now) });
        if (!REDUCED) { wmk.beat(now); $("[data-pacedot]").animate([{ transform: "scale(1)" }, { transform: "scale(1.7)" }, { transform: "scale(1)" }], { duration: 380 }); spikeAt = now; cur.classList.remove("beat"); void cur.offsetWidth; cur.classList.add("beat"); }
      }
      { const a = -260 * (SQ.v - 1) - 11 * SQ.vel; SQ.vel += a * dt; SQ.v += SQ.vel * dt; }
      try {
        if (booting && !REDUCED) { const t = now - B0.t0; if (voice && t > 3100 && t < 4200 && now > fluttered) { voice.thud(0.25 + Math.random() * 0.3, 1.1 + Math.random() * 0.3); fluttered = now + 90 + Math.random() * 130; } bootFrame(t, b); bootUI(t); if (t > END) B0.finish(); }
        else if (!booting) {
          const st = stageAt(scrollY); let k = st.k;
          if (intro > 0 && introFrom) { intro = Math.max(0, intro - dt / 1.4); const e = 1 - intro, ee = e * e * (3 - 2 * e); const m = {} as Stage; for (const key of KEYS) m[key] = lerp(introFrom[key], k[key], ee); k = m; }
          Object.assign(P, k);
          noise = lerp(noise, noiseT, 1 - Math.exp(-dt * 4));
          // your view: springs to a chosen lead, coasts after a drag, drifts home outside "Twelve views"
          if (!U.drag) {
            if (U.tYaw != null) { U.yaw = lerp(U.yaw, U.tYaw, 1 - Math.exp(-dt * 4)); U.pitch = lerp(U.pitch, U.tPitch, 1 - Math.exp(-dt * 4)); if (Math.abs(U.yaw - U.tYaw) < 0.002 && Math.abs(U.pitch - U.tPitch) < 0.002) U.tYaw = null; }
            else { U.yaw += U.vy * dt; U.vy *= Math.exp(-dt * 2.5); if (st.cur !== "angles" && now - U.last > 1500) { const home = Math.round(U.yaw / (2 * Math.PI)) * 2 * Math.PI; U.yaw = lerp(U.yaw, home, 1 - Math.exp(-dt * 1.5)); U.pitch = lerp(U.pitch, 0, 1 - Math.exp(-dt * 1.5)); } }
          }
          const still = REDUCED || st.cur === "angles", idle = still ? 0 : Math.sin(now / 4200) * 0.14 + U.px * 0.12;
          const yaw = P.yaw + U.yaw + idle, pitch = clamp(P.pitch + U.pitch + (still ? 0 : U.py * 0.05), -1.35, 1.35);
          cam.target = [0, 0, 0]; cam.eye = [Math.sin(yaw) * Math.cos(pitch) * P.dist, Math.sin(pitch) * P.dist, Math.cos(yaw) * Math.cos(pitch) * P.dist]; cam.up = [0, 1, 0]; cam.cx = P.hx; cam.cy = P.hy; cam.w = W; cam.h = H; cam.update();
          nearestLead();
          const p = pen(); ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.clearRect(0, 0, W, H);
          drawRibbon(P.ribbon);
          heart.draw(p, cam, b, { at: [0, 0, 0], scale: 1, alpha: P.heart * (1 - 0.45 * noise), highlight: touchRegion && now < touchUntil ? touchRegion : st.cur === "ask" && askPart ? HL[askPart] : null, squash: SQ.v, fill: 1 - 0.7 * noise }, Q.detail);
          // the loop: this beat from its P onset to now, bright; the beat before, faint
          const B = clock.B, start = b.d2 >= B.p_on - 20 ? ht - b.d2 + B.p_on : ht - b.d1 + B.p_on, from = Math.min(start, ht);
          drawLoop(p, cam, noise > 0.5 && vNoisy ? vNoisy : vClean, vFs, from, ht, from - rec.m.rr, { at: [0, 0, 0], scale: 1, alpha: P.loop }, noise > 0.5);
          drawAxes(p, cam, { at: [0, 0, 0], scale: 1, alpha: P.axes }, nearAng < 0.26 ? nearLead : null, `600 13px ${css("--hm")}`);
          drawSats(P.sats, secProg("sources"));
          drawStars(P.stars, dt);
          if (P.ribbon > 0.5) { const s = S.held ? `Beat held · PR ${rec.m.pr} ± ${rec.m.unc.pr} · QRS ${rec.m.qrs} ± ${rec.m.unc.qrs} · QT ${rec.m.qt} ± ${rec.m.unc.qt} ms` : PHT[b.key]; if (phaseEl.textContent !== s) phaseEl.textContent = s; }
          if (P.axes > 0.3) {
            drawView();
            if (U.drag || st.cur !== "angles") picked = null;
            const w = picked && (nearLead !== picked || nearAng >= 0.26) ? `Turning to lead ${picked}` : nearAng < 0.26 ? `Looking from lead ${nearLead}` : `Between ${nearLead} and ${secondLead}`; if (whereEl.textContent !== w) whereEl.textContent = w;
            $$("[data-lead]").forEach((x) => { const yes = picked ? x.dataset.lead === picked : nearAng < 0.26 && x.dataset.lead === nearLead; x.classList.toggle("near", yes); if (x.getAttribute("aria-pressed") !== String(yes)) x.setAttribute("aria-pressed", String(yes)); });
            const k2t = nearAng < 0.26 ? `Recorded lead ${nearLead}` : "Recorded lead"; if (k2.textContent !== k2t) { k2.textContent = k2t; k2.classList.toggle("off", nearAng >= 0.26); }
          }
          if (st.cur === "ask" && dirtyAsk) drawAsk();
          chrome(st.cur); updateSeams(); updateWordmark(now, dt); updateLetters(dt);
          if (partEl.classList.contains("on") && Math.abs(scrollY - partY) > 60) hidePart();
        }
      } catch (e) { report(e); }
    }
    try { drawTrail(now); } catch (e) { report(e); }
    raf = requestAnimationFrame(frame);
  }

  // ── start ──
  history.scrollRestoration = "manual";
  syncTheme(); sizeWorld(); sizeTrail(); splitHeadings();
  chat.innerHTML = `<p class="src">Tap P, QRS or T on the beat, or ask:</p>`;
  Promise.all([fetch("/home/recording.json").then((r) => r.json()), fetch("/home/world.json").then((r) => r.json())]).then(([r, wd]) => {
    if (!alive) return;
    rec = r as Recording; clock = makeClock(rec); II = decodeLead(rec.II); LI = decodeLead(rec.I);
    const w = wd as WorldData; heart = new ContourHeart(w); vFs = w.leadsFs; vClean = vcgFrom(w.clean); vNoisy = vcgFrom(w.noisy);
    $("[data-hr]").textContent = String(rec.m.hr); chat.innerHTML += chips(null);
    buildStars(); measure();
    if (REDUCED) { S.playing = false; selectNear(clock.R[2]); }
    runBoot();
  }).catch((e) => { console.error("home: could not load the demo recording", e); boot.hidden = true; root.classList.remove("booting"); });
  const ro = new ResizeObserver(() => requestAnimationFrame(() => { if (alive) measure(); })); ro.observe(document.body); offs.push(() => ro.disconnect());
  on(window, "resize", () => { measure(); sizeTrail(); });
  raf = requestAnimationFrame(frame);
  (window as unknown as { __HOME: unknown }).__HOME = { S, P, Q, U, G, get booting() { return booting; }, finishBoot: () => B0.finish(), selectNear, resume, ask, lead: () => [nearLead, nearAng], sats: () => satScreen.map((s) => s && { ...s }) };
  return () => { alive = false; cancelAnimationFrame(raf); offs.forEach((f) => f()); html.style.overflow = ""; };
}

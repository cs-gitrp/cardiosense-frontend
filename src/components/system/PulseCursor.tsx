"use client";
/**
 * The site's cursor, on every page but the home page (which drives its own from its recording, engine.ts): the same
 * ring, an exact dot so a click lands where it looks, and a pen trail that spikes at a resting pulse while you move;
 * a click leaves a ring and one drawn beat. Only with a mouse or trackpad and with motion allowed; otherwise the
 * system cursor, unchanged.
 *
 * The ring takes over what the native cursor would have said. It reads the cursor the page asked for (cursor.css
 * hides it with `.pc-on`; `.pc-peek` lets one element's own value show for a moment) and turns it into a mode:
 * pointer -> grows, grab -> dashed, a resize -> arrows. Where the native cursor carries information the ring cannot,
 * it steps aside: text fields (the I-beam), crosshairs and measuring tools, "not allowed", and any modal dialog or
 * popover (the top layer would cover a drawn cursor). Over a picture of any kind (a trace, a chart, the 3D heart, a
 * photo: [data-trace], canvas, img, video, any svg larger than an icon) nothing is drawn: no trail
 * and no beat, so nothing ever looks like part of a measured recording.
 */
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { BARE } from "@/components/layout/SiteShell";
import "./cursor.css";

type Mode = "" | "hov" | "grab" | "ew" | "ns" | "native";
const FIELD = 'input:not([type=range],[type=checkbox],[type=radio],[type=button],[type=submit],[type=reset],[type=color],[type=file],[type=image]),textarea,select,[contenteditable=""],[contenteditable=true]';
const PULSE_MS = 940;
/** Over a picture the pen draws nothing: most of the site's pictures are real recordings or measured results. */
function onPicture(t: Element): boolean {
  if (t.closest("[data-trace], canvas, img, video")) return true;
  // a see-through slider laid over a trace (scrubbing a recording) is the trace too
  if (t.matches("input[type=range]") && t.parentElement?.querySelector("canvas, svg")) return true;
  const svg = t.closest("svg");
  return !!svg && svg.getBoundingClientRect().width > 64;
}   // a resting pulse, about 64 a minute: the trail's spikes only, never shown as a reading

/** The ring's mode for the cursor a page asked for; null when the element has none of its own. */
export function modeOf(c: string): Mode | null {
  if (c === "pointer") return "hov";
  if (c === "grab" || c === "grabbing" || c === "move" || c === "all-scroll") return "grab";
  if (c === "ew-resize" || c === "col-resize" || c === "e-resize" || c === "w-resize") return "ew";
  if (c === "ns-resize" || c === "row-resize" || c === "n-resize" || c === "s-resize") return "ns";
  if (c === "auto" || c === "default" || c === "none" || c === "") return null;   // nothing of its own: ask the parent
  return "native";   // text, crosshair, not-allowed, help, wait, zoom...: the system says it better
}

export function PulseCursor() {
  const path = usePathname();
  const ring = useRef<HTMLDivElement>(null), dot = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null);
  const bare = BARE.includes(path);

  useEffect(() => {
    if (bare) return;
    if (!matchMedia("(hover: hover) and (pointer: fine)").matches || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const html = document.documentElement, R = ring.current!, D = dot.current!, C = cv.current!, ctx = C.getContext("2d")!;
    html.classList.add("pc-on");
    const cache = new WeakMap<Element, Mode | null>();
    let native: Element | null = null;
    const peek = (el: Element): Mode | null => {
      if (cache.has(el)) return cache.get(el)!;
      el.classList.add("pc-peek");
      const m = modeOf(getComputedStyle(el).cursor);
      el.classList.remove("pc-peek");
      // a control can be disabled later, which changes its cursor: ask again each time
      if (!el.matches("button,input,select,[aria-disabled]")) cache.set(el, m);
      return m;
    };
    const resolve = (t: Element): { mode: Mode; at: Element | null } => {
      if (t.closest(FIELD)) return { mode: "native", at: t.closest(FIELD) };
      for (let el: Element | null = t; el && el !== html; el = el.parentElement) {
        const m = peek(el);
        if (m) return { mode: m, at: el };
      }
      return { mode: "", at: null };
    };

    const P = { x: -100, y: -100, rx: -100, ry: -100, mode: "" as Mode, quiet: false, last: 0 };
    const TRAIL: { x: number; y: number; t: number }[] = [], FX: { x: number; y: number; t: number }[] = [];
    let raf = 0, ink = "", pen = "", inks = 0;
    const size = () => { C.width = innerWidth; C.height = innerHeight; };
    size();

    const setMode = (mode: Mode, at: Element | null) => {
      if (native && native !== at) { native.classList.remove("pc-peek"); native = null; }
      if (mode === "native" && at) { at.classList.add("pc-peek"); native = at; }
      if (mode !== P.mode) { R.dataset.mode = mode; D.dataset.mode = mode; P.mode = mode; }
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" && e.pointerType !== "pen") return;
      P.x = e.clientX; P.y = e.clientY; P.last = performance.now();
      D.style.transform = `translate3d(${P.x}px,${P.y}px,0)`;
      R.classList.add("on"); D.classList.add("on");
      const t = e.target as Element;
      const { mode, at } = resolve(t);
      setMode(mode, at);
      P.quiet = mode === "native" || onPicture(t);
      if (!P.quiet) { TRAIL.push({ x: P.x, y: P.y, t: P.last }); if (TRAIL.length > 90) TRAIL.shift(); }
      if (!raf) raf = requestAnimationFrame(frame);
    };
    const onDown = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      R.classList.add("down");
      const t = e.target as Element;
      if (!P.quiet && !t.closest?.(FIELD) && !onPicture(t)) FX.push({ x: e.clientX, y: e.clientY, t: performance.now() });
      if (!raf) raf = requestAnimationFrame(frame);
    };
    const onUp = () => R.classList.remove("down");
    const onLeave = () => { R.classList.remove("on"); D.classList.remove("on"); TRAIL.length = 0; };

    const QRS = (u: number) => (u < 0.18 ? -0.18 * Math.sin((u / 0.18) * Math.PI) : u < 0.5 ? Math.sin(((u - 0.18) / 0.32) * Math.PI) : u < 0.68 ? -0.35 * Math.sin(((u - 0.5) / 0.18) * Math.PI) : 0);
    let prev = performance.now(), drawn = false;
    function frame(now: number) {
      raf = 0;
      const dt = Math.min(0.05, (now - prev) / 1000); prev = now;
      const k = 1 - Math.exp(-dt * 24);
      P.rx += (P.x - P.rx) * k; P.ry += (P.y - P.ry) * k;
      R.style.transform = `translate3d(${P.rx.toFixed(1)}px,${P.ry.toFixed(1)}px,0)`;
      while (TRAIL.length && now - TRAIL[0].t > 720) TRAIL.shift();
      while (FX.length && now - FX[0].t > 1100) FX.shift();
      const busy = TRAIL.length > 1 || FX.length > 0;
      if (busy || drawn) {
        if (now - inks > 500) { const s = getComputedStyle(html); ink = s.getPropertyValue("--ink").trim(); pen = s.getPropertyValue("--pen").trim(); inks = now; }
        ctx.clearRect(0, 0, C.width, C.height); drawn = busy;
        if (TRAIL.length > 1) {
          const sp = (now % PULSE_MS) / 420; let pk = 0;
          ctx.lineWidth = 1.8; ctx.lineJoin = "round"; ctx.lineCap = "round";
          for (let i = 1; i < TRAIL.length; i++) {
            const a = TRAIL[i - 1], b = TRAIL[i], age = (now - b.t) / 720, u = i / (TRAIL.length - 1);
            const tx = b.x - a.x, ty = b.y - a.y, l = Math.hypot(tx, ty) || 1, nx = -ty / l, ny = tx / l;
            const ph = (1 - u - sp) / 0.22, q = ph >= 0 && ph <= 1 && sp < 1.2 ? QRS(ph) * 16 : 0;
            ctx.globalAlpha = (1 - age) * 0.7; ctx.strokeStyle = q ? pen : ink;
            ctx.beginPath(); ctx.moveTo(a.x + nx * pk, a.y + ny * pk); ctx.lineTo(b.x + nx * q, b.y + ny * q); ctx.stroke(); pk = q;
          }
        }
        for (const f of FX) {
          const u = Math.min(1, Math.max(0, (now - f.t) / 1100));
          ctx.globalAlpha = 1 - u; ctx.strokeStyle = pen; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.arc(f.x, f.y, 8 + 46 * (1 - (1 - Math.min(1, u * 1.6)) ** 3), 0, 7); ctx.stroke();
          const draw = Math.min(1, u * 2.2); ctx.strokeStyle = ink; ctx.lineWidth = 1.6; ctx.beginPath();
          for (let i = 0; i <= 60 * draw; i++) {
            const v = i / 60, x = f.x + v * 74, bump = v < 0.18 ? Math.sin((v / 0.18) * Math.PI) * 3 : 0, q = v > 0.3 && v < 0.5 ? QRS((v - 0.3) / 0.2) * 20 : 0, tw = v > 0.62 && v < 0.9 ? Math.sin(((v - 0.62) / 0.28) * Math.PI) * 6 : 0;
            if (i) ctx.lineTo(x, f.y - bump - q - tw); else ctx.moveTo(x, f.y - bump - q - tw);
          }
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }
      // keep going while the ring is still catching up, the trail is fading or a beat is drawing; then sleep
      if (busy || drawn || Math.abs(P.x - P.rx) + Math.abs(P.y - P.ry) > 0.3) raf = requestAnimationFrame(frame);
    }

    addEventListener("pointermove", onMove, { passive: true });
    addEventListener("pointerdown", onDown, { passive: true });
    addEventListener("pointerup", onUp, { passive: true });
    document.addEventListener("pointerleave", onLeave);
    addEventListener("blur", onLeave);
    addEventListener("resize", size);
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener("pointermove", onMove); removeEventListener("pointerdown", onDown); removeEventListener("pointerup", onUp);
      document.removeEventListener("pointerleave", onLeave); removeEventListener("blur", onLeave); removeEventListener("resize", size);
      native?.classList.remove("pc-peek");
      html.classList.remove("pc-on");
    };
  }, [bare]);

  if (bare) return null;
  return (
    <>
      <canvas ref={cv} className="pc-trail" aria-hidden />
      <div ref={ring} className="pc-ring" aria-hidden />
      <div ref={dot} className="pc-dot" aria-hidden />
    </>
  );
}

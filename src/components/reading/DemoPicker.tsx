"use client";
import { useEffect, useRef, useState } from "react";
import { findingFor } from "@/lib/cardiosense/findings";
import type { Sample } from "@/lib/cardiosense/types";
import { useT } from "@/lib/i18n/useT";
import { useLang, useLens } from "@/lib/prefs/useLens";
import { usePrefsOptional } from "@/lib/prefs/PrefsProvider";
import { cssVar, useReducedMotion } from "@/components/see/hooks";
import { loadStrips, type Strip } from "./PaperTrace";

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function sampleTitle(s: Pick<Sample, "description">) {
  return cap(s.description);
}

/** First sentence of a finding's plain words, for a demo. */
function plainLine(code: string, lang: "en" | "hinglish"): string | null {
  const f = findingFor(code);
  if (!f) return null;
  const text = f.me[lang];
  const end = text.search(/[.:](\s|$)/);
  return end > 0 ? text.slice(0, end + 1) : text;
}

/** Five real seconds of the ECG. Pointed at (or focused, or centred on a phone), a pen runs along it in real time. */
function Run({ strip, on }: { strip: Strip | undefined; on: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null), reduced = useReducedMotion(), theme = usePrefsOptional()?.resolvedTheme;
  useEffect(() => {
    const cv = ref.current, ctx = cv?.getContext("2d"); if (!cv || !ctx || !strip) return;
    let raf = 0; const t0 = performance.now();
    const draw = (now: number) => {
      const w = cv.clientWidth, h = cv.clientHeight, d = Math.min(2, window.devicePixelRatio || 1); if (!w) return;
      if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d); }
      const n = strip.uv.length, secs = n / strip.fs, mm = w / (secs * 25), g = (7 * mm) / 1000, hi = Math.max(...strip.uv), lo = Math.min(...strip.uv), y0 = h / 2 + ((hi + lo) / 2) * g, y = (i: number) => y0 - strip.uv[i] * g, x = (i: number) => (i / (n - 1)) * w;
      const ink = cssVar(cv, "--trace", "#241c1a"), pen = cssVar(cv, "--pen", "#cf4430"), run = on && !reduced, k = run ? (((now - t0) / 1000) % secs) / secs : 1, head = Math.floor(k * (n - 1));
      ctx.setTransform(d, 0, 0, d, 0, 0); ctx.clearRect(0, 0, w, h); ctx.lineJoin = "round";
      const path = (a: number, b: number) => { ctx.beginPath(); for (let i = a; i <= b; i++) { if (i === a) ctx.moveTo(x(i), y(i)); else ctx.lineTo(x(i), y(i)); } ctx.stroke(); };
      ctx.strokeStyle = ink; ctx.lineWidth = 1.6; ctx.globalAlpha = run ? 0.3 : 0.85; path(0, n - 1); ctx.globalAlpha = 1;
      if (run) { ctx.strokeStyle = ink; ctx.lineWidth = 2; path(0, head); ctx.fillStyle = pen; ctx.beginPath(); ctx.arc(x(head), y(head), 4.5, 0, 7); ctx.fill(); raf = requestAnimationFrame(draw); }
    };
    draw(performance.now());
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => { if (!raf) draw(performance.now()); }); ro?.observe(cv);
    return () => { cancelAnimationFrame(raf); ro?.disconnect(); };
  }, [strip, on, reduced, theme]);
  return <canvas ref={ref} aria-hidden />;
}

/** The demo ECGs, shown as what they are: each row is that recording's own heartbeat. */
export function DemoPicker({ samples, onPick, disabled }: { samples: Sample[]; onPick: (s: Sample) => void; disabled?: boolean }) {
  const t = useT(), lens = useLens(), lang = useLang();
  const [strips, setStrips] = useState<Record<string, Strip>>({});
  const [on, setOn] = useState<string | null>(null);
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => { let live = true; loadStrips().then((s) => { if (live) setStrips(s); }).catch(() => { /* rows read without it */ }); return () => { live = false; }; }, []);
  // no pointer to hover with: the row in the middle of the screen runs
  useEffect(() => {
    if (!list.current || typeof IntersectionObserver === "undefined" || window.matchMedia?.("(hover: hover)").matches) return;
    const io = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) setOn((e.target as HTMLElement).dataset.name ?? null); }, { rootMargin: "-46% 0px -46% 0px" });
    list.current.querySelectorAll("li").forEach((li) => io.observe(li));
    return () => io.disconnect();
  }, [samples]);
  return (
    <ul className="strips" ref={list} onPointerLeave={(e) => { if (e.pointerType === "mouse") setOn(null); }}>
      {samples.map((s) => {
        const age = s.age != null ? String(s.age).replace(/\.0$/, "") : null;
        const sex = s.sex === "male" ? t("demo.male") : s.sex === "female" ? t("demo.female") : s.sex;
        const line = lens !== "clinician" ? plainLine(s.label, lang) : null, strip = strips[s.name];
        return (
          <li key={s.name} data-name={s.name} data-on={on === s.name ? "" : undefined}>
            <button type="button" disabled={disabled} onClick={() => onPick(s)} onPointerEnter={(e) => { if (e.pointerType === "mouse") setOn(s.name); }} onFocus={() => setOn(s.name)} onBlur={() => setOn(null)}>
              <span className="strip-name">
                <b>{sampleTitle(s)}</b>
                {lens === "clinician" && <i className="font-mono">{s.label}</i>}
                {line && <span>{line}</span>}
              </span>
              <span className="strip-run"><Run strip={strip} on={on === s.name} />{strip && <i className="font-mono" aria-hidden>{strip.lead}</i>}</span>
              <span className="strip-who">{[age && t("demo.years", { n: age }), sex, s.heart_rate_bpm != null && `${Math.round(s.heart_rate_bpm)} bpm`].filter(Boolean).map((x) => <span key={String(x)}>{x}</span>)}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

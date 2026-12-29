"use client";
/** Seven numbers, each drawn out of its own tests: one dot for every call, heartbeat or photo, the wrong ones in ink. The page
 *  scrolls through them; between two numbers the whole crowd runs through a heartbeat. All the words are in the page itself. */
import "./proof.css";
import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { ArrowDown } from "lucide-react";
import { Popover } from "@/components/ui/Popover";
import { cssVar, useReducedMotion } from "@/components/see/hooks";
import { int } from "@/lib/cardiosense/hood/format";
import { createCrowd, type Crowd } from "./crowd";
import { SCENES, type Scene } from "./scenes";

/** Which number the page has been scrolled to: `gone` pixels into the wall, `step` pixels each. */
export const sceneAt = (gone: number, step: number, count: number) => (step > 0 ? Math.min(count - 1, Math.max(0, Math.round(gone / step))) : 0);

const dots = (x: Scene) => (x.wrong === null ? `One for every ${x.dot[0]}. This number counts ECGs, not right answers.`
  : `One for every ${x.dot[0]}, ${x.wrong ? `${int(x.wrong)} of them wrong${x.wrong / x.n < 0.02 ? " and drawn larger, so you can find them" : ""}` : "and none of them wrong"}.`);

export function Proof({ scenes = SCENES, after }: { scenes?: Scene[]; /** id of what follows, for those who came for the tables */ after: string }) {
  const root = useRef<HTMLElement>(null), stage = useRef<HTMLDivElement>(null), wall = useRef<HTMLDivElement>(null);
  const crowd = useRef<Crowd | null>(null), going = useRef<{ to: number; until: number } | null>(null), now = useRef(0);
  const [on, setOn] = useState(0), [per, setPer] = useState(1), [flat, setFlat] = useState(false), still = useReducedMotion() || flat;

  // the page's own scroll picks the number
  const step = useCallback(() => { const r = root.current, s = stage.current; return r && s && scenes.length > 1 ? (r.offsetHeight - s.offsetHeight) / (scenes.length - 1) : 0; }, [scenes.length]);
  const top = useCallback(() => (root.current ? root.current.getBoundingClientRect().top + window.scrollY : 0), []);
  const show = useCallback((i: number) => {
    if (now.current === i) return; now.current = i; setOn(i);
    if (root.current?.querySelector('.proof-says [aria-expanded="true"]')) document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
  }, []);
  useEffect(() => {
    let raf = 0;
    const read = () => {
      raf = 0; const g = going.current;
      if (g) { if (Math.abs(window.scrollY - g.to) > 3 && performance.now() < g.until) return; going.current = null; }
      show(sceneAt(window.scrollY - top(), step(), scenes.length));
    };
    const ask = () => { if (!raf) raf = requestAnimationFrame(read); };
    // ?n=beats, from the home page: opens on that number
    const asked = scenes.findIndex((s) => s.id === new URLSearchParams(window.location.search).get("n"));
    if (asked > 0 && window.scrollY < 10 && !window.location.hash) window.scrollTo(0, Math.round(top() + step() * asked));
    ask(); window.addEventListener("scroll", ask, { passive: true }); window.addEventListener("resize", ask);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("scroll", ask); window.removeEventListener("resize", ask); };
  }, [scenes, show, step, top]);
  const go = (i: number) => {
    const to = Math.round(top() + step() * i); if (now.current === i && Math.abs(window.scrollY - to) < step() / 2) return;
    going.current = { to, until: performance.now() + 1600 }; show(i);
    window.scrollTo({ top: to, behavior: still ? "auto" : "smooth" });
  };

  // the crowd: drawn into a canvas of its own, a new one when the way of drawing changes
  useEffect(() => {
    const box = wall.current; if (!box) return;
    const cv = document.createElement("canvas"); cv.setAttribute("aria-hidden", "true"); box.prepend(cv);
    const ink = (v: string, or: string) => cssVar(document.documentElement, v, or);
    let c: Crowd | null = null;
    try {
      c = createCrowd(cv, scenes, { still, pad: () => parseFloat(getComputedStyle(box).paddingLeft) || 20, inks: () => ({ right: ink("--pen", "#cf4430"), warm: ink("--artery", "#e28f78"), wrong: ink("--ink", "#241a18"), plain: ink("--vessel", "#7180b6") }), onLost: () => setFlat(true) });
      c.show(now.current); setPer(c.per(now.current));
    } catch { if (!still) setFlat(true); }
    crowd.current = c;
    const look = new MutationObserver(() => c?.paint()); look.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    const move = (e: PointerEvent) => { if (e.pointerType === "touch") return; const b = cv.getBoundingClientRect(); c?.pointer(e.clientX - b.left, e.clientY - b.top); }, out = () => c?.pointer(-999, -999);
    box.addEventListener("pointermove", move); box.addEventListener("pointerleave", out);
    return () => { look.disconnect(); box.removeEventListener("pointermove", move); box.removeEventListener("pointerleave", out); c?.stop(); crowd.current = null; cv.remove(); };
  }, [scenes, still]);
  useEffect(() => { const c = crowd.current; if (c) { c.show(on); setPer(c.per(on)); } }, [on]);

  const s = scenes[on];
  return (
    <section className="proof" ref={root} aria-labelledby="proof-h" style={{ ["--steps" as string]: scenes.length }}>
      <div className="proof-stage" ref={stage}>
        <div className="proof-top">
          <h1 id="proof-h" className="display-m">We counted every answer.</h1>
          {s.wrong === null ? <p>Each <i className="proof-key" data-plain aria-hidden /><span className="sr-only">dot</span> is one ECG from a hospital it had never seen.</p>
            : <p>Each <i className="proof-key" aria-hidden /><span className="sr-only">red dot</span> is one real test. Each <i className="proof-key" data-wrong aria-hidden /><span className="sr-only">dark dot</span> is one it got wrong.</p>}
        </div>
        <div className="proof-wall" ref={wall}>
          {per > 1 && <small>On this screen, one dot is {per} {s.dot[1]}.</small>}
        </div>
        <div className="proof-says">
          {scenes.map((x, i) => (
            <article key={x.id} className="proof-say" data-on={i === on || undefined} onFocusCapture={() => go(i)}>
              <h2><span className="sr-only">{x.numeral}. </span>{x.head}</h2>
              <div>
                <p>{x.line}</p>
                <Popover up align="start" label={`${x.numeral}: what it was measured on`} trigger={({ props }) => <button type="button" {...props} className="proof-ask">What it was measured on</button>}>
                  <div className="proof-card">
                    <dl>
                      {x.facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
                      <div><dt>The dots</dt><dd>{dots(x)}</dd></div>
                      <div><dt>Result file</dt><dd className="proof-file">{x.file.split("/").map((f, j) => <Fragment key={j}>{j > 0 && <>/<wbr /></>}{f}</Fragment>)}</dd></div>
                    </dl>
                    <a className="pen-link" href={x.more.href}>{x.more.text}</a>
                  </div>
                </Popover>
              </div>
            </article>
          ))}
        </div>
        <nav aria-label="The numbers" className="proof-rail">
          <ol>
            {scenes.map((x, i) => <li key={x.id}><button type="button" aria-current={i === on || undefined} aria-label={`${x.numeral}: ${x.head.replace("\n", " ")}`} onClick={() => go(i)}>{x.numeral}</button></li>)}
          </ol>
          <a href={`#${after}`}>All results <ArrowDown size={16} aria-hidden /></a>
        </nav>
      </div>
    </section>
  );
}

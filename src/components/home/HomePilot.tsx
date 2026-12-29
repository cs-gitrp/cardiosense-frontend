"use client";
import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePrefsOptional } from "@/lib/prefs/PrefsProvider";
import { SCENES } from "@/components/proof/scenes";
import proof from "@/lib/cardiosense/hood/data/proof.json";
import { startHome } from "./engine";
import "./home.css";

const INF = proof.infarcts;
const row = (s: (typeof SCENES)[number]) => ({ id: s.id, href: `/evidence?n=${s.id}`, numeral: s.numeral, head: s.alone ?? s.head, line: s.line });
const said = (ids: string[]) => SCENES.filter((s) => ids.includes(s.id)).map(row);
const TALLY = [
  ...said(["unlikely"]),
  { id: "infarcts", href: "/evidence#infarcts", numeral: `${INF.named + INF.unsettled}`, head: "It speaks up even when it can\u2019t be sure.", line: `Of ${INF.n} test ECGs with a certain infarct, it named ${INF.named} and sent ${INF.unsettled} more to a doctor with \u201cI can\u2019t settle this\u201d.` },
  ...said(["abroad", "beats", "red"]),
];
const DEMO = "/read?demo=ptbxl00057_norm";
const stage = (o: Record<string, number>) => JSON.stringify(o);

/** palette: "base" is the current identity; "warm" is the A/B experiment (same page, warmer theme variables only). */
export default function HomePilot({ palette = "base" }: { palette?: "base" | "warm" }) {
  const root = useRef<HTMLDivElement>(null);
  const prefs = usePrefsOptional();
  const setTheme = useRef(prefs?.setTheme); setTheme.current = prefs?.setTheme;
  useEffect(() => {
    if (!root.current) return;
    return startHome(root.current, { setTheme: (t) => setTheme.current?.(t) });
  }, []);
  return (
    <div className={`hp booting${palette === "warm" ? " warm" : ""}`} ref={root}>
      {/* the world: one canvas behind the whole page, drawn by one pen */}
      <canvas className="world" data-world aria-hidden />

      <div className="boot" data-boot role="region" aria-label="Opening film">
        <p className="time" data-time>Tuesday, 6:40 pm</p>
        <p className="say" data-say>Walking home.</p>
        <div className="watch" data-watch aria-hidden>
          <div className="case"><div className="screen">
            <div className="hd"><span>ECG</span><span data-wsec>0 s</span></div>
            <canvas data-wcv width={420} height={200} />
            <span className="msg" data-wmsg>Rest a finger on the crown</span>
            <span className="open" data-wopen>Open in CardioSense</span>
          </div></div><i className="crown" />
        </div>
        <div className="bar"><i data-bootbar /></div>
        <div className="boot-acts"><button className="snd" data-sound aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden><path d="M4 9.5v5h3.2L12 18.6V5.4L7.2 9.5H4Z" fill="currentColor" /><path className="w1" d="M15.2 9.2c1.6 1.6 1.6 4 0 5.6" /><path className="w2" d="M17.8 6.8c3 3 3 7.4 0 10.4" /><path className="x" d="m15.6 9.6 4.8 4.8m0-4.8-4.8 4.8" /></svg><span>Heart sound</span></button><button className="skip" data-skip>Skip intro</button></div>
      </div>

      <header className="top" data-top>
        <a className="mark" href="#top" aria-label="CardioSense, back to top">
          <svg viewBox="0 0 30 30" aria-hidden><ellipse cx="15" cy="15" rx="13" ry="13" fill="none" stroke="currentColor" strokeWidth="1.3" /><ellipse cx="15" cy="15" rx="13" ry="5" fill="none" stroke="currentColor" strokeWidth="1.1" opacity=".55" /><path d="M8 18 C 10 6, 15 6, 16 14 C 17 22, 22 22, 23 10" fill="none" stroke="var(--accent)" strokeWidth="1.8" strokeLinecap="round" /></svg>
          <span>cardiosense</span>
        </a>
        <nav className="nav" aria-label="Main">
          <Link href="/read">Read</Link><Link href="/learn">Learn</Link><Link href="/my-heart">My heart</Link><Link href="/guide">CardioBot</Link><Link href="/evidence">Under the hood</Link>
        </nav>
        <div className="tools">
          <button className="snd icon" data-sound aria-pressed="false" aria-label="Heart sound" title="Heart sound"><svg viewBox="0 0 24 24" aria-hidden><path d="M4 9.5v5h3.2L12 18.6V5.4L7.2 9.5H4Z" fill="currentColor" /><path className="w1" d="M15.2 9.2c1.6 1.6 1.6 4 0 5.6" /><path className="w2" d="M17.8 6.8c3 3 3 7.4 0 10.4" /><path className="x" d="m15.6 9.6 4.8 4.8m0-4.8-4.8 4.8" /></svg></button>
          <div className="theme" role="group" aria-label="Theme"><button data-theme-set="light" aria-pressed="true">Day</button><button data-theme-set="dark" aria-pressed="false">Night</button></div>
          <Link className="btn sm" href="/read" data-magnet>Read a recording</Link>
        </div>
      </header>

      <main className="hp-main" id="main">
        {/* 1. the hero: the heart draws its shape, and the trace runs out of it */}
        <section className="sec hero" id="top" data-stage={stage({ hx: 0.69, hy: 0.44, dist: 11.5, yaw: -0.45, pitch: 0.34, heart: 1, loop: 1, axes: 0, sats: 0, stars: 0, ribbon: 1 })} data-stage-m={stage({ hx: 0.5, hy: 0.31, dist: 15, yaw: -0.45, pitch: 0.34, heart: 1, loop: 1, axes: 0, sats: 0, stars: 0, ribbon: 0 })} aria-labelledby="h1">
          <div className="col">
            <h1 className="display rv" id="h1"><span>Every heartbeat</span> <span>draws a shape.</span></h1>
            <p className="lede rv" style={{ ["--d" as string]: "120ms" }}>An ECG is that shape seen from twelve sides. Bring yours from a watch, a printout, a photo or a file: CardioSense reads it in plain words, and tells you what it can&rsquo;t.</p>
            <div className="ctas rv" style={{ ["--d" as string]: "200ms" }}><Link className="btn" href={DEMO} data-magnet>Open the demo reading</Link><Link className="link" href="/read">Read your own</Link></div>
          </div>
          <p className="heartnote rv" style={{ ["--d" as string]: "300ms" }}><i data-pacedot /><span>A real recording, PTB-XL 57, beating at its own <b className="mono" data-hr>65</b> a minute. The coral loop is its electrical path this beat; the heart is drawn, not imaged.</span></p>
          <div className="orbit hero-orbit" data-orbit data-cursor="Drag to turn · tap a part" aria-hidden />
          <div className="ribbon-hit" data-ribbon data-cursor="Drag the paper" tabIndex={0} role="slider" aria-label="The recording's lead II. Drag, or use the arrow keys, to stop on a beat." aria-valuemin={1} aria-valuemax={11} aria-valuenow={1} />
          <div className="ribbon-meta"><span>Lead II, recorded · 25 mm/s</span><span className="ph" data-phase>Ventricles fire</span><button className="play" data-play hidden>Keep it running</button></div>
        </section>

        <div className="seam" data-seam aria-hidden><svg><path className="tr" /><circle className="pd" r="4.5" /></svg><div className="tag"><span className="mono">01</span><b>Twelve views of one heart</b></div></div>
        {/* 2. every angle is a lead */}
        <section className="sec angles" id="angles" data-stage={stage({ hx: 0.68, hy: 0.5, dist: 12.5, yaw: 0, pitch: 0.05, heart: 0.75, loop: 1, axes: 1, sats: 0, stars: 0, ribbon: 0 })} data-stage-m={stage({ hx: 0.5, hy: 0.25, dist: 18, yaw: 0, pitch: 0.05, heart: 0.75, loop: 1, axes: 1, sats: 0, stars: 0, ribbon: 0 })} aria-labelledby="h-angles">
          <div className="col">
            <p className="kick rv">Twelve views of one heart</p>
            <h2 className="display rv" id="h-angles">Every angle is a lead.</h2>
            <p className="lede rv">Drag the heart, or pick a lead. The line below is what an electrode at your eye would record: the heart&rsquo;s electrical loop, seen from where you stand.</p>
            <div className="leads rv" role="group" aria-label="Look from a lead">
              {["I", "II", "III", "aVR", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6"].map((l) => <button key={l} data-lead={l}>{l}</button>)}
            </div>
            <div className="view rv"><p className="where" data-where>Looking from the front</p><canvas data-viewcv aria-label="The trace an electrode at your viewpoint would record" /><p className="key"><span className="k1">Your view, rebuilt</span><span className="k2" data-k2>Recorded lead</span></p></div>
            <p className="fine rv">The loop is rebuilt from the recording&rsquo;s twelve leads with the Kors matrix (Kors et al., 1990), the method the See room uses. Lead directions are textbook approximations.</p>
          </div>
          <div className="orbit" data-orbit data-cursor="Drag to look around · tap a part" aria-hidden />
        </section>

        <div className="seam" data-seam aria-hidden><svg><path className="tr" /><circle className="pd" r="4.5" /></svg><div className="tag"><span className="mono">02</span><b>Any recording</b></div></div>
        {/* 3. any recording */}
        <section className="sec sources" id="sources" data-stage={stage({ hx: 0.77, hy: 0.5, dist: 17, yaw: 0.5, pitch: 0.28, heart: 0.85, loop: 0.8, axes: 0, sats: 1, stars: 0, ribbon: 0 })} data-stage-m={stage({ hx: 0.5, hy: 0.27, dist: 25, yaw: 0.5, pitch: 0.22, heart: 0.85, loop: 0.8, axes: 0, sats: 1, stars: 0, ribbon: 0 })} aria-labelledby="h-src">
          <div className="stick"><div className="col">
            <p className="kick rv">Any recording</p>
            <h2 className="display rv" id="h-src">However it was recorded, it&rsquo;s the same heart.</h2>
            <ol className="srcs rv" data-srcs>
              <li data-k="watch"><b>A watch strip</b><span>Single-lead ECGs from a smartwatch export, kept day by day in your diary.</span></li>
              <li data-k="print"><b>A hospital printout</b><span>The 12-lead sheet from a clinic, read lead by lead, its printed labels translated.</span></li>
              <li data-k="photo"><b>A photo of paper</b><span>Flat, bright and square-on works best. If a photo is too poor to trust, it says so.</span></li>
              <li data-k="file"><b>A scan or a file</b><span>PDFs, scans, and the files ECG machines and datasets save.</span></li>
            </ol>
            <div className="out rv"><canvas data-ocv aria-hidden /><span>Illustration: one demo recording stands in for all four</span></div>
          </div><div className="srcs-hit" data-srcshit aria-hidden /></div>
        </section>

        <div className="seam" data-seam aria-hidden><svg><path className="tr" /><circle className="pd" r="4.5" /></svg><div className="tag"><span className="mono">03</span><b>Plain words</b></div></div>
        {/* 4. three honest answers */}
        <section className="sec answers" id="answers" data-stage={stage({ hx: 0.71, hy: 0.5, dist: 15.5, yaw: -0.2, pitch: 0.3, heart: 0.8, loop: 1, axes: 0, sats: 0, stars: 1, ribbon: 0 })} data-stage-m={stage({ hx: 0.5, hy: 0.25, dist: 23, yaw: -0.2, pitch: 0.1, heart: 0.8, loop: 1, axes: 0, sats: 0, stars: 1, ribbon: 0 })} aria-labelledby="h-ans">
          <div className="col">
            <p className="kick rv">Plain words</p>
            <h2 className="display rv" id="h-ans">Three honest answers.</h2>
            <p className="lede rv">Each of 71 findings comes back likely, unlikely or can&rsquo;t tell. The demo&rsquo;s circle its heart: the nearer, the more likely. Touch one to see which.</p>
            <dl className="counts rv" data-counts />
            <button className="btn ghost rv" data-noise>Add heavy noise to this recording</button>
            <div className="refusal" data-refusal hidden><p className="stamp">Not read</p><p>Noisy in all 12 leads: usually movement, shivering or electrical interference. Rather than guess, CardioSense reads nothing and says why.</p><ul><li>Lie still and relaxed, arms by your sides.</li><li>Keep warm, so muscles don&rsquo;t shiver.</li><li>Move phone chargers and other mains devices away.</li></ul></div>
          </div>
          <div className="stars-hit" data-starshit aria-hidden />
          <div className="tip" data-tip role="status" />
        </section>

        <div className="seam" data-seam aria-hidden><svg><path className="tr" /><circle className="pd" r="4.5" /></svg><div className="tag"><span className="mono">04</span><b>CardioBot</b></div></div>
        {/* 5. ask about any beat: CardioBot, previewed with the app's own explanations */}
        <section className="sec ask" id="ask" data-stage={stage({ hx: 0.86, hy: 0.3, dist: 17, yaw: -0.5, pitch: 0.1, heart: 0.9, loop: 0.7, axes: 0, sats: 0, stars: 0, ribbon: 0 })} data-stage-m={stage({ hx: 0.82, hy: 0.12, dist: 34, yaw: -0.5, pitch: 0.1, heart: 0.8, loop: 0.6, axes: 0, sats: 0, stars: 0, ribbon: 0 })} aria-labelledby="h-ask">
          <div className="wide">
            <div className="ask-head"><p className="kick rv">CardioBot</p><h2 className="display rv" id="h-ask">Ask about any beat.</h2><p className="lede rv">Tap a part of this beat. CardioBot answers from the reading, and its numbers come only from your recording.</p></div>
            <div className="ask-body rv">
              <div className="beatpad"><canvas data-askcv aria-hidden /><div className="hot" data-hots /></div>
              <div className="chat" data-chat aria-live="polite" />
            </div>
            <p className="fine rv">This preview answers with CardioSense&rsquo;s own explanations and the demo&rsquo;s measurements. In the app, CardioBot answers live once you open a reading. <Link className="link" href="/guide">Open CardioBot</Link></p>
          </div>
        </section>

        <div className="seam" data-seam aria-hidden><svg><path className="tr" /><circle className="pd" r="4.5" /></svg><div className="tag"><span className="mono">05</span><b>Under the hood</b></div></div>
        {/* 6. how it reads */}
        <section className="sec how" id="how" data-stage={stage({ hx: 0.9, hy: 0.14, dist: 32, yaw: 0.8, pitch: 0.2, heart: 0.35, loop: 0.4, axes: 0, sats: 0, stars: 0, ribbon: 0 })} data-stage-m={stage({ hx: 0.88, hy: 0.07, dist: 44, yaw: 0.8, pitch: 0.2, heart: 0.3, loop: 0.3, axes: 0, sats: 0, stars: 0, ribbon: 0 })} aria-labelledby="h-how">
          <div className="wide">
            <p className="kick rv">Under the hood</p>
            <h2 className="display rv" id="h-how">How it reads a heart.</h2>
            <ol className="pipe" data-pipe>
              <li className="rv"><i>1</i><b>Brings it in</b><span>Files from ECG machines, datasets and watch exports. Photos and scans are traced back into signals first.</span></li>
              <li className="rv"><i>2</i><b>Checks the quality</b><span>Recordings too noisy to trust are refused, with the reason and how to record again.</span></li>
              <li className="rv"><i>3</i><b>Measures each wave</b><span>A model trained to find wave boundaries measures PR, QRS and QT, within a few milliseconds of the GE 12SL program.</span></li>
              <li className="rv"><i>4</i><b>Reads 71 findings</b><span>An ensemble of models, checked on 3,000 recordings from each of five outside collections: ranking scores from 0.875 to 0.950.</span></li>
              <li className="rv"><i>5</i><b>Says what it can&rsquo;t tell</b><span>Calibrated cut-offs turn each probability into likely, unlikely, or can&rsquo;t tell.</span></li>
              <li className="rv"><i>6</i><b>Explains</b><span>In plain words, every number traceable to the reading, and CardioBot for your questions.</span></li>
            </ol>
          </div>
        </section>

        <div className="seam" data-seam aria-hidden><svg><path className="tr" /><circle className="pd" r="4.5" /></svg><div className="tag"><span className="mono">06</span><b>The proof</b></div></div>
        {/* 7. the numbers, as large as they deserve; each opens the wall it was counted on */}
        <section className="sec tally" id="proof" data-stage={stage({ hx: 0.9, hy: 0.1, dist: 40, yaw: 1, pitch: 0.2, heart: 0, loop: 0, axes: 0, sats: 0, stars: 0, ribbon: 0 })} data-stage-m={stage({ hx: 0.88, hy: 0.07, dist: 50, yaw: 1, pitch: 0.2, heart: 0, loop: 0, axes: 0, sats: 0, stars: 0, ribbon: 0 })} aria-labelledby="h-proof">
          <div className="wide">
            <p className="kick rv">The proof</p>
            <h2 className="display rv" id="h-proof">Don&rsquo;t take our word for it.</h2>
            <p className="lede rv">Every number here was counted, test by test. Open one and see each of them as a dot, the wrong ones too.</p>
            <ul className="big">
              {TALLY.map((s) => <li key={s.id}><Link href={s.href}><b>{s.numeral}</b><span><strong>{s.head}</strong><small>{s.line}</small></span></Link></li>)}
            </ul>
          </div>
        </section>

        <div className="seam" data-seam aria-hidden><svg><path className="tr" /><circle className="pd" r="4.5" /></svg><div className="tag"><span className="mono">07</span><b>Your turn</b></div></div>
        {/* 8. your turn: the heart comes back */}
        <section className="sec end" id="end" data-stage={stage({ hx: 0.72, hy: 0.44, dist: 12, yaw: -0.5, pitch: 0.36, heart: 1, loop: 1, axes: 0, sats: 0, stars: 0, ribbon: 0 })} data-stage-m={stage({ hx: 0.5, hy: 0.24, dist: 17, yaw: -0.5, pitch: 0.36, heart: 1, loop: 1, axes: 0, sats: 0, stars: 0, ribbon: 0 })} aria-labelledby="h-end">
          <div className="col">
            <h2 className="display huge rv" id="h-end">Your turn.</h2>
            <p className="lede rv">Bring a watch export, a printout or a photo. Nothing to sign up for.</p>
            <div className="ctas rv"><Link className="btn" href="/read" data-magnet>Read your recording</Link><Link className="link" href={DEMO}>Open the demo reading</Link></div>
            <ul className="more rv">
              <li><Link href="/my-heart"><b>My heart</b><span>Keep readings and watch strips on this device.</span></Link></li>
              <li><Link href="/learn"><b>Learn</b><span>The atlas of 71 findings, with real examples.</span></Link></li>
              <li><Link href="/evidence"><b>Under the hood</b><span>How well each finding is read, and what it leaves to a doctor.</span></Link></li>
            </ul>
          </div>
          <div className="orbit end-orbit" data-orbit data-cursor="Tap a part" aria-hidden />
        </section>
      </main>

      <footer className="foot" id="foot" data-stage={stage({ hx: 0.5, hy: 0.2, dist: 30, yaw: 0, pitch: 0.3, heart: 0, loop: 0, axes: 0, sats: 0, stars: 0, ribbon: 0 })} aria-label="Footer">
        <div className="wm" data-wm data-cursor="Poke a letter" />
        <div className="fine-row"><span>Not a diagnosis: for learning, and for talking to your doctor. Demo data: PTB-XL record 57, PhysioNet, CC BY 4.0.</span><nav aria-label="Footer"><a href="/limits">Limits</a><a href="/research">Research</a><a href="/data">Data</a><a href="/changes">What changed</a><button data-replay>Replay the intro</button></nav></div>
      </footer>

      <nav className="rail" data-rail aria-label="Chapters"><a href="#top">Heartbeat</a><a href="#angles">Twelve views</a><a href="#sources">Any recording</a><a href="#answers">Answers</a><a href="#ask">CardioBot</a><a href="#how">How</a><a href="#proof">Proof</a><i className="needle" data-needle /></nav>
      <canvas className="trail" data-trail aria-hidden />
      <div className="cur" data-cur aria-hidden><div className="ring" /><span className="lab" data-curlab /></div>
      <div className="pc-dot" data-curdot aria-hidden />
      <div className="partlabel" data-partlabel role="status" aria-live="polite" />
    </div>
  );
}

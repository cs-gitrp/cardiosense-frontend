"use client";
import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePrefsOptional } from "@/lib/prefs/PrefsProvider";
import { startHome } from "./engine";
import "./home.css";

const DEMO = "/read?demo=ptbxl00057_norm";
const Beat = ({ w = 26 }: { w?: number }) => (
  <svg viewBox="0 0 26 14" width={w} aria-hidden><path pathLength={1} d="M1 9h6l2-3 2 3h2l2-8 2.5 12 1.5-5h3l1 1h3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
);
const Under = () => (
  <svg viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden><path pathLength={1} d="M0 6h40l3-4 3 4h3l3-6 3.5 8 2-4h4l2 2h36.5" fill="none" stroke="var(--flesh)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" style={{ strokeDasharray: 1 }} /></svg>
);

function Ctas({ second }: { second?: boolean }) {
  return (
    <div className="ctas">
      <Link className="btn" href={DEMO} data-magnet data-cursor-hide>Open the demo reading <Beat /></Link>
      <Link className="link" href="/read" data-cursor-hide>{second ? "Read your own" : "Read your own recording"}</Link>
    </div>
  );
}

export default function HomePilot() {
  const root = useRef<HTMLDivElement>(null);
  const prefs = usePrefsOptional();
  const setTheme = useRef(prefs?.setTheme); setTheme.current = prefs?.setTheme;
  useEffect(() => {
    if (!root.current) return;
    return startHome(root.current, { setTheme: (t) => setTheme.current?.(t) });
  }, []);
  return (
    <div className="hp booting" ref={root}>
      {/* the opening film: drawn on the same paper, by the same pen */}
      <div className="boot paper" data-boot aria-label="Opening film" role="region">
        <div className="scene" data-scene>
          <svg className="walk" data-walk aria-hidden>
            <path className="ground" data-ground />
            <g data-fig><path className="limb" data-legb /><path className="limb" data-armb /><path className="body" data-torso /><path className="limb" data-legf /><circle className="body" data-head /><path className="limb" data-armf /><rect className="wb" data-wwatch rx="2" /></g>
          </svg>
        </div>
        <p className="time" data-time>Tuesday, 6:40 pm</p>
        <p className="say" data-say>Walking home.</p>
        <div className="watch" data-watch aria-hidden>
          <svg viewBox="-40 -150 330 600"><path className="st" d="M70 -150 C 74 -60, 80 -10, 82 0 M180 -150 C 176 -60, 170 -10, 168 0 M82 300 C 80 320, 74 380, 70 450 M168 300 C 170 320, 176 380, 180 450" /><rect className="ln" x="0" y="0" width="250" height="300" rx="62" /><rect className="ln" x="252" y="84" width="14" height="42" rx="5" /></svg>
          <div className="screen"><div className="hd"><span>ECG · lead I</span><span data-wsec>0 s</span></div><canvas data-wcv width={420} height={200} /><span className="msg" data-wmsg>Rest a finger on the crown</span><span className="open" data-wopen>Open in CardioSense</span><i className="fill" data-wfill /></div>
        </div>
        <svg className="finger" data-finger viewBox="0 0 70 150" aria-hidden><path d="M20 150 C 18 100, 16 60, 20 30 C 23 8, 47 8, 50 30 C 54 60, 52 100, 50 150" /></svg>
        <div className="bar"><i data-bootbar /></div>
        <button className="skip" data-skip>Skip intro</button>
      </div>

      <header className="top" data-top>
        <a className="mark" href="#top" data-cursor-hide aria-label="CardioSense, back to top">
          <svg viewBox="0 0 34 20" aria-hidden><path d="M1 13h7l2.5-4 2.5 4h2l2-11 3 17 2.5-6h3l2 2h5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /><circle className="dot" data-markdot cx="33" cy="15" r="2.6" fill="var(--flesh)" /></svg>cardiosense
        </a>
        <nav className="nav" aria-label="Main">
          <Link href="/read" data-cursor-hide>Read<Under /></Link><Link href="/learn" data-cursor-hide>Learn<Under /></Link>
          <Link href="/my-heart" data-cursor-hide>My heart<Under /></Link><Link href="/evidence" data-cursor-hide>Under the hood<Under /></Link>
        </nav>
        <div className="tools">
          <div className="theme" role="group" aria-label="Theme"><button data-theme-set="light" aria-pressed="true">Paper</button><button data-theme-set="dark" aria-pressed="false">Night</button></div>
          <Link className="btn" href="/read" data-magnet data-cursor-hide>Read a recording</Link>
        </div>
      </header>

      <main className="hp-main" id="main">
        <section className="hero" id="top" aria-labelledby="h1">
          <div className="grid">
            <div className="hero-copy">
              <p className="label rv"><Beat w={22} />Heart recordings, read in plain words</p>
              <h1 className="display" id="h1">
                <span className="rv" style={{ display: "block", ["--d" as string]: "60ms" }}>Read the heart</span>
                <span className="rv" style={{ display: "block", ["--d" as string]: "130ms" }}>recording from</span>
                <span className="rv" style={{ display: "block", ["--d" as string]: "190ms" }}><span className="roll" data-roll><span data-rollin>your watch.</span></span></span>
              </h1>
              <div className="rest">
                <p className="lede rv" style={{ ["--d" as string]: "260ms" }}>CardioSense draws it out, reads it, and tells you plainly what it can say, and what it can&apos;t.</p>
                <div className="rv" style={{ ["--d" as string]: "320ms" }}><Ctas /></div>
                <p className="pace rv" style={{ ["--d" as string]: "380ms" }}><span className="pulse" data-pacedot /><span>Beating at <b className="mono" data-hr>65</b> a minute, the demo recording&apos;s own pace. Load yours and the page keeps yours.</span></p>
              </div>
            </div>
            <div className="figure rv" style={{ ["--d" as string]: "80ms" }}>
              <svg viewBox="0 0 400 470" aria-hidden><path data-body pathLength={1} d="M6 470 C 8 380, 50 318, 128 300 C 160 292, 176 280, 178 252 C 178 240, 176 232, 172 222 C 152 208, 144 184, 144 156 C 144 116, 168 92, 200 92 C 232 92, 256 116, 256 156 C 256 184, 248 208, 228 222 C 224 232, 222 240, 222 252 C 224 280, 240 292, 272 300 C 350 318, 392 380, 394 470" /></svg>
              <div className="anchor a-hero" data-anchor="hero" />
              <p className="figcap">An illustration timed by this recording&apos;s measurements, not a picture of a heart.</p>
            </div>
          </div>
          <div className="strip" data-strip data-cursor="Drag">
            <canvas data-scv tabIndex={0} role="slider" aria-label="Ten seconds of a real heart recording, lead II. Drag the paper or use the arrow keys to stop on a beat." aria-valuemin={1} aria-valuemax={11} aria-valuenow={1} />
            <div className="now" aria-live="off"><p className="ph" data-ph>Ventricles fire</p><p className="ms" data-ms>0 ms after the spike</p><p className="tx" data-tx /><dl className="legend" data-legend hidden /></div>
            <button className="play" data-play hidden>Keep it running</button>
            <div className="meta"><span>Lead II<span className="long"> · PTB-XL record 57</span> · 25 mm/s · 10 mm/mV</span><span data-hint>Drag the paper to stop on a beat</span></div>
          </div>
          <div className="hero-after"><p className="lede">CardioSense draws it out, reads it, and tells you plainly what it can say, and what it can&apos;t.</p><div style={{ marginTop: 22 }}><Ctas second /></div></div>
        </section>

        <div className="seam" data-seam="1" data-label="Any recording" aria-hidden><svg><path className="tr" /><circle className="pd" r="4.5" /></svg><div className="tag"><span className="mono">01</span><b>Any recording</b></div></div>

        <section className="ch belt" id="ch-read" data-ch aria-labelledby="h-read">
          <div className="stick">
            <div className="grid"><div className="ch-head"><p className="label"><span className="no">01</span><i className="tick" />Any recording</p><h2 className="display" id="h-read">However your heart got recorded, it ends up as the same line.</h2></div></div>
            <div className="belt-body">
              <ol className="inputs" data-inputs>
                <li data-k="watch"><span className="n">01</span><div><h3>A watch strip</h3><p>Single-lead ECGs from a smartwatch export, kept day by day in your diary.</p></div></li>
                <li data-k="print"><span className="n">02</span><div><h3>A printout</h3><p>The 12-lead sheet from a clinic, read lead by lead, with its printed labels translated.</p></div></li>
                <li data-k="photo"><span className="n">03</span><div><h3>A phone photo</h3><p>Flat, bright and square-on works best. If a photo is too poor to trust, it says so instead of guessing.</p></div></li>
                <li data-k="file"><span className="n">04</span><div><h3>A scan or a file</h3><p>PDFs, scans, and the files ECG machines and datasets save.</p></div></li>
              </ol>
              <div className="table">
                <div className="desk paper" data-desk aria-hidden><i className="baseline" /><div className="reader" data-reader><i /><b /></div></div>
                <div className="out"><canvas data-ocv /><span>Illustration: one demo recording stands in for all four</span></div>
              </div>
            </div>
          </div>
        </section>

        <div className="seam" data-seam="2" data-label="Touch any beat" aria-hidden><svg><path className="tr" /><circle className="pd" r="4.5" /></svg><div className="tag"><span className="mono">02</span><b>Touch any beat</b></div></div>

        <section className="ch beat" id="ch-beat" data-ch aria-labelledby="h-beat">
          <div className="grid">
            <div className="left">
              <p className="label rv"><span className="no">02</span><i className="tick" />Touch any beat</p>
              <h2 className="display rv" id="h-beat" style={{ ["--d" as string]: "70ms" }}>Every beat is three small events. Stop on one and watch them.</h2>
              <p className="lede rv" style={{ marginTop: 24, ["--d" as string]: "130ms" }}>Pick a beat. The heart holds that moment, and the same beat stays chosen whichever depth of detail you read it in.</p>
              <div className="tabs rv" role="group" aria-label="How much detail" style={{ ["--d" as string]: "180ms" }}>
                <button data-lens="me" aria-pressed="true">Me</button><button data-lens="learner" aria-pressed="false">Learner</button><button data-lens="clinician" aria-pressed="false">Clinician</button>
              </div>
              <canvas className="beatcv rv" data-beatcv style={{ ["--d" as string]: "220ms" }} data-cursor="Next beat" aria-label="The chosen beat, enlarged, with its measured parts marked" />
              <ol className="steps rv" data-steps style={{ ["--d" as string]: "260ms" }} />
            </div>
            <div className="right"><div className="stage"><div className="anchor a-beat" data-anchor="beat" /><div className="partread" data-partread aria-live="polite"><h3>Touch the heart</h3><p>Each part tells you what it does. Drag to turn it.</p></div></div></div>
          </div>
        </section>

        <div className="seam" data-seam="3" data-label="Honest answers" aria-hidden><svg><path className="tr" /><circle className="pd" r="4.5" /></svg><div className="tag"><span className="mono">03</span><b>Honest answers</b></div></div>

        <section className="ch" id="ch-calls" data-ch aria-labelledby="h-calls">
          <div className="grid">
            <div className="ch-head"><p className="label rv"><span className="no">03</span><i className="tick" />Honest answers</p><h2 className="display rv" id="h-calls" style={{ ["--d" as string]: "70ms" }}>It answers in three words, and &ldquo;can&rsquo;t tell&rdquo; is one of them.</h2><p className="lede rv" style={{ ["--d" as string]: "130ms" }}>Each of the 71 findings it checks is a dot. These are the demo recording&rsquo;s. Hover or tap one to see which finding it is.</p></div>
            <div className="answers" data-answers />
            <div className="refused rv" data-refused>
              <div className="why"><span className="stamp">Not read</span><h3>The same recording, with heavy noise added</h3><p className="lede" style={{ fontSize: 15.5, marginTop: 8 }}>The reader refused it rather than guess. Nothing was read, and it said why:</p><ul data-badwhy /></div>
              <canvas data-badcv aria-label="The noisy recording the reader refused" />
            </div>
          </div>
        </section>

        <div className="seam" data-seam="4" data-label="It stays with you" aria-hidden><svg><path className="tr" /><circle className="pd" r="4.5" /></svg><div className="tag"><span className="mono">04</span><b>It stays with you</b></div></div>

        <section className="ch" id="ch-stay" data-ch aria-labelledby="h-stay">
          <div className="grid">
            <div className="ch-head"><p className="label rv"><span className="no">04</span><i className="tick" />It stays with you</p><h2 className="display rv" id="h-stay" style={{ ["--d" as string]: "70ms" }}>Ask about it, keep it, and learn what the patterns mean.</h2></div>
            <div className="stay" data-stay>
              <article className="rv"><svg data-art="ask" aria-hidden /><h3>Ask about a beat</h3><p>Point at the trace and ask. Answers cite their sources and never invent a number.</p></article>
              <article className="rv" style={{ ["--d" as string]: "90ms" }}><svg data-art="keep" aria-hidden /><h3>Keep a diary</h3><p>Readings and watch strips stay on your device, on a timeline you can compare and print.</p></article>
              <article className="rv" style={{ ["--d" as string]: "150ms" }}><svg data-art="learn" aria-hidden /><h3>Learn the patterns</h3><p>An atlas of all 71 findings, each with real examples from public data.</p></article>
            </div>
          </div>
        </section>

        <div className="seam" data-seam="5" data-label="Under the hood" aria-hidden><svg><path className="tr" /><circle className="pd" r="4.5" /></svg><div className="tag"><span className="mono">05</span><b>Under the hood</b></div></div>

        <section className="ch hood" id="ch-check" data-ch aria-labelledby="h-check">
          <div className="grid">
            <div className="ch-head"><p className="label rv"><span className="no">05</span><i className="tick" />Under the hood</p><h2 className="display rv" id="h-check" style={{ ["--d" as string]: "70ms" }}>Checked on hospitals it never learned from.</h2><p className="lede rv" style={{ ["--d" as string]: "130ms" }}>How often the reader ranks a recording that has a finding above one that doesn&rsquo;t (AUC: 1 is perfect, 0.5 a coin toss), on 3,000 recordings from each of five outside collections.</p></div>
            <table className="rv" style={{ ["--d" as string]: "160ms" }}>
              <thead><tr><th>Collection</th><th>Where</th><th>0.5 → 1</th><th style={{ textAlign: "right" }}>AUC</th></tr></thead>
              <tbody data-checks />
            </table>
            <p className="note rv">Measured 16 Dec 2026 on the served model. A high ranking score doesn&rsquo;t make every call right: cut-offs carry over less well between hospitals, which is one reason some findings come back as &ldquo;can&rsquo;t tell&rdquo;.</p>
          </div>
        </section>
      </main>

      <footer className="foot paper" data-foot>
        <div className="grid">
          <div className="say"><h2 className="display">Your turn.</h2><p className="lede">Bring a watch export, a printout or a photo. Nothing to sign up for.</p><div className="ctas"><Link className="btn" href="/read" data-magnet data-cursor-hide>Read your recording <Beat /></Link><Link className="link" href={DEMO} data-cursor-hide>Open the demo reading</Link></div></div>
          <div className="anchor a-foot" data-anchor="foot" data-fixed />
        </div>
        <svg className="word" viewBox="0 0 1800 300" aria-hidden><text x="-6" y="250" data-wordmark>cardiosense</text></svg>
        <div className="fine"><span>Not a diagnosis. For learning, and for talking to your doctor. Demo data: PTB-XL record 57, PhysioNet, CC BY 4.0.</span><button data-replay>Replay the intro</button></div>
      </footer>

      <div className="heartw" data-heartw role="img" aria-label="A model of a heart beating at the demo recording's pace. Touch a part to hear what it does; drag to turn it." data-cursor="Touch">
        <div className="shadow" data-hshadow /><canvas data-hcv /><img data-hposter src="/home/heart-poster.webp" alt="" hidden />
      </div>
      <svg className="wire" aria-hidden><path data-wirep /><circle data-wired r="4" opacity="0" /></svg>
      <nav className="rail" data-rail aria-label="Chapters"><a href="#ch-read">Any recording</a><a href="#ch-beat">A beat</a><a href="#ch-calls">Answers</a><a href="#ch-stay">Stays</a><a href="#ch-check">Checked</a><i className="track" /><i className="needle" data-needle /></nav>
      <div className="cur" data-cur aria-hidden><div className="ring"><span data-curlab /></div></div>
    </div>
  );
}

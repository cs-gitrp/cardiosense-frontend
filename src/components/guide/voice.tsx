"use client";
/** CardioBot's voice. Reading aloud uses the voices on this device: nothing leaves it. Speaking a question uses the
 *  browser's own speech service, which in Chrome and Edge sends the sound to Google or Microsoft, so the first press says
 *  so and asks. Both are absent where the browser can't do them. */
import { useEffect, useRef, useState } from "react";
import { Mic, Square, Volume2 } from "lucide-react";

type Rec = { lang: string; interimResults: boolean; continuous: boolean; start(): void; stop(): void; abort(): void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null; onend: (() => void) | null; onerror: ((e: { error: string }) => void) | null };
const Recognition = () => (typeof window === "undefined" ? null : ((window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec }).SpeechRecognition ?? (window as unknown as { webkitSpeechRecognition?: new () => Rec }).webkitSpeechRecognition ?? null));
const OK_KEY = "cs-voice-ok";

/** Words to read: the citation markers [1] are links, not speech. */
export const spoken = (text: string) => text.replace(/\s*\[\d+\]/g, "").replace(/\u2060/g, "");

export function ReadAloud({ text, onSpeaking }: { text: string; onSpeaking?: (on: boolean) => void }) {
  const [can, setCan] = useState(false), [on, setOn] = useState(false);
  useEffect(() => { setCan(typeof window !== "undefined" && "speechSynthesis" in window); return () => { if (on) window.speechSynthesis.cancel(); }; }, [on]);
  if (!can) return null;
  const go = () => {
    const s = window.speechSynthesis;
    if (on) { s.cancel(); setOn(false); onSpeaking?.(false); return; }
    s.cancel();
    const u = new SpeechSynthesisUtterance(spoken(text));
    u.lang = /\b(?:hai|aap|nahi|kya)\b/i.test(text) ? "hi-IN" : "en-IN"; u.rate = 0.98;
    u.onend = u.onerror = () => { setOn(false); onSpeaking?.(false); };
    setOn(true); onSpeaking?.(true); s.speak(u);
  };
  return <button type="button" className="gc-voice" aria-pressed={on} onClick={go}>{on ? <Square size={13} aria-hidden /> : <Volume2 size={14} aria-hidden />} {on ? "Stop" : "Read aloud"}</button>;
}

/** A microphone that types what you say into the box, after saying where the sound goes. */
export function SpeakButton({ onText, onListening }: { onText: (t: string, final: boolean) => void; onListening?: (on: boolean) => void }) {
  const [can, setCan] = useState(false), [on, setOn] = useState(false), [ask, setAsk] = useState(false), [problem, setProblem] = useState("");
  const rec = useRef<Rec | null>(null);
  useEffect(() => { setCan(!!Recognition()); return () => rec.current?.abort(); }, []);
  if (!can) return null;
  const start = () => {
    const R = Recognition(); if (!R) return;
    const r = new R(); rec.current = r; r.lang = "en-IN"; r.interimResults = true; r.continuous = false;
    r.onresult = (e) => { let t = "", fin = false; for (let i = 0; i < e.results.length; i++) { t += e.results[i][0].transcript; fin = fin || e.results[i].isFinal; } onText(t, fin); };
    r.onerror = (e) => setProblem(e.error === "not-allowed" ? "The microphone was not allowed. You can still type." : "That didn't come through. Try again, or type.");
    r.onend = () => { setOn(false); onListening?.(false); };
    setProblem(""); setOn(true); onListening?.(true); r.start();
  };
  const press = () => {
    if (on) { rec.current?.stop(); return; }
    let ok = false; try { ok = localStorage.getItem(OK_KEY) === "1"; } catch { /* private mode */ }
    if (ok) start(); else setAsk(true);
  };
  return (
    <span className="gc-mic-wrap">
      <button type="button" className="gc-mic" aria-pressed={on} aria-label={on ? "Stop listening" : "Speak your question"} onClick={press}><Mic size={19} aria-hidden /></button>
      {ask && (
        <span className="gc-mic-ask" role="dialog" aria-label="Before you speak">
          <span>Your browser turns speech into text with its maker&rsquo;s service (Google in Chrome, Microsoft in Edge), so the sound of your question goes to them. CardioSense keeps none of it.</span>
          <span className="gc-mic-acts">
            <button type="button" className="btn-primary" onClick={() => { try { localStorage.setItem(OK_KEY, "1"); } catch { /* private mode */ } setAsk(false); start(); }}>Speak</button>
            <button type="button" className="btn-secondary" onClick={() => setAsk(false)}>I&rsquo;ll type</button>
          </span>
        </span>
      )}
      {problem && <span role="status" className="gc-mic-problem">{problem}</span>}
    </span>
  );
}

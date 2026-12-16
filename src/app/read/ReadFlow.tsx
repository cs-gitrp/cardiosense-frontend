"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, BookOpen } from "lucide-react";
import { ApiError, analyzeFiles, getSampleAnalysis, getSamples } from "@/lib/cardiosense/client";
import type { Analysis, Sample } from "@/lib/cardiosense/types";
import { DemoPicker, sampleTitle } from "@/components/reading/DemoPicker";
import { ReadingView } from "@/components/reading/ReadingView";
import { Uploader, type UploadRequest } from "@/components/reading/Uploader";
import { ErrorState, Working } from "@/components/system/States";

export const SAVED_EXAMPLE = { url: "/examples/ptbxl00057_norm.json", name: "ptbxl00057_norm" } as const;

type Phase =
  | { k: "intake" }
  | { k: "working"; label: string }
  | { k: "result"; analysis: Analysis; title: string; saved?: boolean; fromDemo?: boolean }
  | { k: "error"; error: unknown; retry: () => void; from: "demo" | "upload" };

const NEEDS_RATE = /sampling rate/i;

export default function ReadFlow() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const demo = params.get("demo");
  const [phase, setPhase] = useState<Phase>({ k: "intake" });
  const [samples, setSamples] = useState<Sample[] | null>(null);
  const [samplesLive, setSamplesLive] = useState(true);
  const [askRate, setAskRate] = useState<string | null>(null);
  const run = useRef<AbortController | null>(null);

  useEffect(() => {
    const ctrl = new AbortController();
    getSamples({ signal: ctrl.signal })
      .then((s) => { setSamples(s); setSamplesLive(true); })
      .catch(async () => {
        if (ctrl.signal.aborted) return;
        // the list itself is static: show it from the saved copy, so the page never looks empty
        try {
          const r = await fetch("/examples/samples.json");
          setSamples(r.ok ? await r.json() : []);
        } catch { setSamples([]); }
        setSamplesLive(false);
      });
    return () => ctrl.abort();
  }, []);

  const start = () => {
    run.current?.abort();
    run.current = new AbortController();
    return run.current.signal;
  };

  const loadSaved = useCallback(async () => {
    setPhase({ k: "working", label: "Opening the saved example" });
    try {
      const r = await fetch(SAVED_EXAMPLE.url);
      if (!r.ok) throw new Error(String(r.status));
      setPhase({ k: "result", analysis: await r.json(), title: "Normal ECG", saved: true });
    } catch (e) {
      setPhase({ k: "error", error: e, retry: () => void loadSaved(), from: "demo" });
    }
  }, []);

  const loadDemo = useCallback(async (name: string) => {
    const signal = start();
    setPhase({ k: "working", label: "Reading the demo ECG" });
    try {
      const a = await getSampleAnalysis(name, { signal });
      const s = samples?.find((x) => x.name === name);
      setPhase({ k: "result", analysis: a, title: s ? sampleTitle(s) : name, fromDemo: true });
    } catch (e) {
      if (signal.aborted) return;
      setPhase({ k: "error", error: e, retry: () => void loadDemo(name), from: "demo" });
    }
  }, [samples]);

  useEffect(() => {
    if (demo) void loadDemo(demo);
    else {  // back from a demo: its reading goes with it; an upload's or the saved example's stays
      run.current?.abort();
      setPhase((p) => (p.k === "result" && p.fromDemo ? { k: "intake" } : p.k === "working" ? { k: "intake" } : p));
    }
    // samples only improve the title; reloading for them would read the demo twice
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demo]);

  useEffect(() => () => run.current?.abort(), []);

  const upload = async (r: UploadRequest) => {
    const signal = start();
    setPhase({ k: "working", label: r.files.length === 1 ? `Reading ${r.files[0].name}` : `Reading ${r.files.length} files` });
    try {
      const a = await analyzeFiles(r.files, { fs: r.fs, units: r.units, signal });
      setAskRate(null);
      const main = r.files.find((f) => f.name.toLowerCase().endsWith(".hea")) ?? r.files[0];
      setPhase({ k: "result", analysis: a, title: main.name });
      window.scrollTo({ top: 0 });
    } catch (e) {
      if (signal.aborted) return;
      if (e instanceof ApiError && e.kind === "invalid" && NEEDS_RATE.test(e.message)) {
        setAskRate(e.message);
        setPhase({ k: "intake" });
        return;
      }
      setPhase({ k: "error", error: e, retry: () => void upload(r), from: "upload" });
    }
  };

  const again = () => {
    run.current?.abort();
    setPhase({ k: "intake" });
    if (demo) router.push(pathname);
  };

  if (phase.k === "result") {
    const idx = samples?.findIndex((s) => s.name === demo) ?? -1;
    const next = idx >= 0 && samples ? samples[(idx + 1) % samples.length] : null;
    // a demo opened from a link may be read before the demo list arrives: name it once the list is here
    const title = phase.fromDemo && idx >= 0 && samples ? sampleTitle(samples[idx]) : phase.title;
    return (
      <ReadingView
        analysis={phase.analysis}
        title={title}
        badge={
          phase.saved ? (
            <p className="mb-1 inline-flex items-center gap-1.5 rounded-full bg-sky-50 px-2.5 py-0.5 text-xs font-medium text-sky-800">
              <BookOpen size={12} aria-hidden /> Saved example: a reading stored earlier, shown while the service is unreachable
            </p>
          ) : demo ? (
            <p className="mb-1 text-sm text-text-muted">Demo ECG from the PTB-XL test set</p>
          ) : (
            <p className="mb-1 text-sm text-text-muted">Your upload (read in memory, not kept)</p>
          )
        }
        actions={
          <>
            <button type="button" className="btn-secondary" onClick={again}>
              <ArrowLeft size={15} aria-hidden /> Read another
            </button>
            {next && !phase.saved && (
              <button type="button" className="btn-secondary" onClick={() => router.push(`${pathname}?demo=${next.name}`)}>
                Next demo: {sampleTitle(next)}
              </button>
            )}
          </>
        }
      />
    );
  }

  const busy = phase.k === "working";
  return (
    <div className="space-y-8">
      <header className="max-w-3xl">
        <h1 className="font-display text-3xl font-semibold tracking-tight text-text sm:text-4xl">Read an ECG</h1>
        <p className="mt-3 text-text-muted">
          Upload a 12-lead recording, or fewer leads, and see what the models read: each finding is called likely, unlikely,
          or <span className="italic">can&apos;t tell</span> when the evidence isn&apos;t there. Your file is read in memory and not kept.
        </p>
      </header>

      {phase.k === "working" && <Working label={phase.label} />}
      {phase.k === "error" && (
        <ErrorState error={phase.error} onRetry={phase.retry}>
          {phase.error instanceof ApiError && ["unreachable", "timeout", "offline"].includes(phase.error.kind) && (
            <button type="button" className="btn-secondary" onClick={() => void loadSaved()}>Open the saved example</button>
          )}
          <button type="button" className="btn-secondary" onClick={again}>Back</button>
        </ErrorState>
      )}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <section aria-labelledby="up-h" className="space-y-4">
          <h2 id="up-h" className="font-display text-lg font-semibold text-text">Your recording</h2>
          <Uploader onSubmit={upload} busy={busy} askRate={!!askRate} rateMessage={askRate} />
        </section>
        <section aria-labelledby="demo-h" className="space-y-4">
          <div>
            <h2 id="demo-h" className="font-display text-lg font-semibold text-text">Or a demo ECG</h2>
            <p className="mt-1 text-sm text-text-muted">Real recordings from the PTB-XL test set, which the models never trained on.</p>
          </div>
          {samples === null ? (
            <ul className="grid gap-2 sm:grid-cols-2" aria-hidden>
              {Array.from({ length: 6 }, (_, i) => <li key={i} className="h-[60px] animate-pulse rounded-xl bg-surface-3 motion-reduce:animate-none" />)}
            </ul>
          ) : samples.length === 0 ? (
            <p className="text-sm text-text-muted">The demo list couldn&apos;t be loaded.</p>
          ) : (
            <>
              {!samplesLive && (
                <p className="rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-sm text-text-muted">
                  The reading service isn&apos;t answering right now, so demos can&apos;t be read live.{" "}
                  <button type="button" className="font-medium text-text underline underline-offset-2" onClick={() => void loadSaved()}>
                    Open the saved example
                  </button>{" "}
                  meanwhile.
                </p>
              )}
              <DemoPicker samples={samples} disabled={busy} onPick={(s) => router.push(`${pathname}?demo=${s.name}`)} />
            </>
          )}
        </section>
      </div>
    </div>
  );
}

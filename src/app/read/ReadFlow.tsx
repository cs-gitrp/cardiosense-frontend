"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, BookOpen } from "lucide-react";
import { ApiError, analyzeFiles, getSampleAnalysis, getSamples, type Who } from "@/lib/cardiosense/client";
import type { Analysis, Sample } from "@/lib/cardiosense/types";
import "@/components/reading/reading.css";
import { loadWorld } from "@/components/heart/HeartStage";
import { Formats } from "@/components/reading/Formats";
import { DemoPicker, sampleTitle } from "@/components/reading/DemoPicker";
import { ReadingView } from "@/components/reading/ReadingView";
import { Uploader, type UploadRequest } from "@/components/reading/Uploader";
import { SayWhose } from "@/components/reading/WhoseHeart";
import { SaveToKeep } from "@/components/keep/SaveToKeep";
import { ErrorState, Working } from "@/components/system/States";
import { useT } from "@/lib/i18n/useT";
import { setPendingWatchFiles } from "@/lib/watch/pending";
import { isPdf, photoRefusal, printedDate, readPhoto, type PhotoAnalysis, type PhotoLayout, type PhotoRefusal } from "@/lib/cardiosense/photo";
import { PhotoProgress } from "@/components/photo/PhotoProgress";
import { Now } from "@/components/reading/Now";
import { PhotoRefusalPanel } from "@/components/photo/PhotoRefusalPanel";
import { todayIso } from "@/components/keep/useKeep";

export const SAVED_EXAMPLE = { url: "/examples/ptbxl00057_norm.json", name: "ptbxl00057_norm" } as const;

type Phase =
  | { k: "intake" }
  | { k: "working"; label: string }
  | { k: "photo"; file: File; upload: number | null }
  | { k: "refused"; refusal: PhotoRefusal; file: File; layout: PhotoLayout | null; who: Who }
  | { k: "result"; analysis: Analysis; title: string; saved?: boolean; fromDemo?: boolean; photo?: File }
  | { k: "error"; error: unknown; retry: () => void; from: "demo" | "upload" };

const NEEDS_RATE = /sampling rate/i, NEEDS_UNITS = /does not say its units|state the units|choose the units/i;

export default function ReadFlow() {
  const t = useT();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const demo = params.get("demo");
  const [phase, setPhase] = useState<Phase>({ k: "intake" });
  const [samples, setSamples] = useState<Sample[] | null>(null);
  const [samplesLive, setSamplesLive] = useState(true);
  const [ask, setAsk] = useState<{ for: "rate" | "units"; said: string } | null>(null);
  const run = useRef<AbortController | null>(null);
  // what was last sent, to read it again once someone says whose heart it is
  const last = useRef<((who: Who) => void) | null>(null);
  // the same printout photographed again: the camera opens at once, and whose heart it is isn't asked twice
  const [retake, setRetake] = useState<{ who: Who; camera: boolean } | null>(null);
  const lastWho = useRef<Who>({});
  // the picture of a photo reading, shown under its traced lines; a PDF page can't be shown as an image
  const photoFile = phase.k === "result" ? phase.photo ?? null : null;
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!photoFile || isPdf(photoFile) || typeof URL.createObjectURL !== "function") { setPhotoUrl(null); return; }
    const u = URL.createObjectURL(photoFile);
    setPhotoUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [photoFile]);
  // watch ECGs have their own reader: hand the files over in memory and open the watch diary's import
  const toWatch = useCallback((files: File[]) => {
    setPendingWatchFiles(files);
    router.push("/my-heart/watch/import");
  }, [router]);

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
    setPhase({ k: "working", label: t("demo.openingSaved") });
    try {
      const r = await fetch(SAVED_EXAMPLE.url);
      if (!r.ok) throw new Error(String(r.status));
      setPhase({ k: "result", analysis: await r.json(), title: "Normal ECG", saved: true });
      window.scrollTo({ top: 0 });
    } catch (e) {
      setPhase({ k: "error", error: e, retry: () => void loadSaved(), from: "demo" });
    }
  }, []);

  const loadDemo = useCallback(async (name: string) => {
    const signal = start();
    setPhase({ k: "working", label: t("demo.readingDemo") });
    window.scrollTo({ top: 0 });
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

  // the drawn heart is fetched while people choose and wait, so it is ready when the answer is
  useEffect(() => { loadWorld().catch(() => { /* the reading stands without it */ }); }, []);
  useEffect(() => () => run.current?.abort(), []);

  const upload = async (r: UploadRequest) => {
    const signal = start();
    last.current = (who) => void upload({ ...r, who }); setRetake(null);
    setPhase({ k: "working", label: r.files.length === 1 ? t("upload.readingOne", { name: r.files[0].name }) : t("upload.readingMany", { n: r.files.length }) });
    try {
      const a = await analyzeFiles(r.files, { fs: r.fs, units: r.units, ...r.who, signal });
      setAsk(null);
      const main = r.files.find((f) => f.name.toLowerCase().endsWith(".hea")) ?? r.files[0];
      setPhase({ k: "result", analysis: a, title: main.name });
      window.scrollTo({ top: 0 });
    } catch (e) {
      if (signal.aborted) return;
      const need = e instanceof ApiError && e.kind === "invalid" ? (e.body?.code === "units" || NEEDS_UNITS.test(e.message) ? "units" : NEEDS_RATE.test(e.message) ? "rate" : null) : null;
      if (need) {
        setAsk({ for: need, said: (e as ApiError).message });
        setPhase({ k: "intake" });
        return;
      }
      setPhase({ k: "error", error: e, retry: () => void upload(r), from: "upload" });
    }
  };

  const readPhotoFile = async (file: File, layout: PhotoLayout | null, who: Who) => {
    const signal = start();
    last.current = (w) => void readPhotoFile(file, layout, w); lastWho.current = who; setRetake(null);
    setPhase({ k: "photo", file, upload: 0 });
    try {
      const a = await readPhoto(file, {
        layout, ...who, signal,
        onUpload: (f) => { if (!signal.aborted) setPhase((p) => (p.k === "photo" ? { ...p, upload: f } : p)); },
      });
      if (signal.aborted) return;
      setPhase({ k: "result", analysis: a, title: file.name, photo: file });
      window.scrollTo({ top: 0 });
    } catch (e) {
      if (signal.aborted) return;
      const r = photoRefusal(e);
      if (r) setPhase({ k: "refused", refusal: r, file, layout, who });
      else setPhase({ k: "error", error: e, retry: () => void readPhotoFile(file, layout, who), from: "upload" });
    }
  };

  const again = () => {
    run.current?.abort(); setRetake(null);
    setPhase({ k: "intake" });
    if (demo) router.push(pathname);
  };

  if (phase.k === "result") {
    const idx = samples?.findIndex((s) => s.name === demo) ?? -1;
    const next = idx >= 0 && samples ? samples[(idx + 1) % samples.length] : null;
    // a demo opened from a link may be read before the demo list arrives: name it once the list is here
    const title = phase.fromDemo && idx >= 0 && samples ? sampleTitle(samples[idx]) : phase.title;
    const pa = phase.photo ? (phase.analysis as PhotoAnalysis) : null;
    return (
      <ReadingView
        whose={!demo && !phase.saved && last.current && phase.analysis.safety?.age_known === false ? <SayWhose onAgain={(w) => last.current?.(w)} /> : undefined}
        photoSrc={photoUrl}
        photoAgain={phase.photo ? { camera: () => { again(); setRetake({ who: lastWho.current, camera: true }); }, file: () => { again(); setRetake({ who: lastWho.current, camera: false }); window.scrollTo({ top: 0 }); } } : undefined}
        analysis={phase.analysis}
        title={title}
        guide={{ demoId: phase.saved ? SAVED_EXAMPLE.name : phase.fromDemo ? demo : null }}
        badge={
          phase.saved ? (
            <p className="chip mb-2">
              <BookOpen size={12} aria-hidden /> {t("demo.badgeSaved")}
            </p>
          ) : demo ? (
            <p className="mb-1 text-sm text-ink-2">{t("demo.badgeDemo")}</p>
          ) : phase.photo ? (
            <p className="mb-1 text-sm text-ink-2">{t("photo.badge")}</p>
          ) : (
            <p className="mb-1 text-sm text-ink-2">{t("demo.badgeUpload")}</p>
          )
        }
        actions={
          <>
            <SaveToKeep
              analysis={phase.analysis}
              title={title}
              source={phase.saved ? { kind: "example", name: SAVED_EXAMPLE.name } : demo ? { kind: "demo", name: demo } : phase.photo ? { kind: "photo", name: phase.title } : { kind: "upload", name: phase.title }}
              photo={pa ? { file: phase.photo ?? null, date: printedDate(pa.printout, todayIso()) } : undefined}
            />
            <button type="button" className="btn-secondary" onClick={again}>
              <ArrowLeft size={15} aria-hidden /> {t("demo.another")}
            </button>
            {next && !phase.saved && (
              <button type="button" className="btn-secondary" onClick={() => router.push(`${pathname}?demo=${next.name}`)}>
                {t("demo.next", { name: sampleTitle(next) })}
              </button>
            )}
          </>
        }
      />
    );
  }

  const busy = phase.k === "working" || phase.k === "photo";
  return (
    <div className="rd-in">
      <header className="rd-head">
        <h1 className="display-xl">{t("upload.title")}</h1>
        <p className="lede">{t("upload.intro")}</p>
      </header>

      {phase.k === "working" && <Working label={phase.label} strip={demo ?? undefined} />}
      {phase.k === "photo" && <PhotoProgress name={phase.file.name} upload={phase.upload} onCancel={again} />}
      {phase.k === "refused" && (
        <PhotoRefusalPanel r={phase.refusal} onAnother={again}
          onLayout={(l) => void readPhotoFile(phase.file, l, phase.who)}
          onRetry={() => void readPhotoFile(phase.file, phase.layout, phase.who)} />
      )}
      {phase.k === "error" && (
        <ErrorState error={phase.error} onRetry={phase.retry}>
          {phase.error instanceof ApiError && ["unreachable", "timeout", "offline"].includes(phase.error.kind) && (
            <button type="button" className="btn-secondary" onClick={() => void loadSaved()}>{t("demo.openSaved")}</button>
          )}
          <button type="button" className="btn-secondary" onClick={again}>{t("demo.back")}</button>
        </ErrorState>
      )}
      {phase.k === "error" && <Now />}

      <div hidden={busy}>
        <section aria-labelledby="up-h">
          <h2 id="up-h" className="sr-only">{t("upload.yours")}</h2>
          <Uploader start={retake} onSubmit={upload} busy={busy} askRate={ask?.for === "rate"} askUnits={ask?.for === "units"} rateMessage={ask?.said} onWatch={toWatch} onPhoto={(f, layout, who) => void readPhotoFile(f, layout, who)} />
        </section>
        <section aria-labelledby="demo-h" className="rd-demos">
          <div className="rd-demos-head">
            <h2 id="demo-h" className="display-m">{t("demo.title")}</h2>
            <p>{t("demo.intro")}</p>
          </div>
          {samples === null ? (
            <ul className="strips strips-wait" aria-hidden>
              {Array.from({ length: 6 }, (_, i) => <li key={i} />)}
            </ul>
          ) : samples.length === 0 ? (
            <p className="text-sm text-ink-2">{t("demo.noList")}</p>
          ) : (
            <>
              {!samplesLive && (
                <p className="rounded-sm border border-[color:var(--call-unsure-line)] bg-unsure-soft px-4 py-3 text-sm text-ink-2">
                  {t("demo.unreachable")}{" "}
                  <button type="button" className="font-medium text-ink underline underline-offset-2" onClick={() => void loadSaved()}>
                    {t("demo.openSaved")}
                  </button>{" "}
                  {t("demo.meanwhile")}
                </p>
              )}
              <DemoPicker samples={samples} disabled={busy} onPick={(s) => router.push(`${pathname}?demo=${s.name}`)} />
            </>
          )}
        </section>
        <Formats />
      </div>
    </div>
  );
}

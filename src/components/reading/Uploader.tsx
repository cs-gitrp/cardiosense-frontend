"use client";
import { useEffect, useId, useRef, useState } from "react";
import { Camera, X } from "lucide-react";
import dynamic from "next/dynamic";
import { PaperTrace } from "./PaperTrace";
import { WhoseHeart, readAge } from "./WhoseHeart";
import type { Who } from "@/lib/cardiosense/client";
import { ACCEPTED, checkUpload, type UploadCheck } from "@/lib/cardiosense/reading";
import { Segmented } from "@/components/ui/Segmented";
import { useT } from "@/lib/i18n/useT";
import { cn } from "@/lib/utils";
import { isWatchInput } from "@/lib/watch/importer";
import { PHOTO_EXT, checkPhoto, isPdf, isPhotoFile } from "@/lib/cardiosense/photo";
import { setPendingPhotoFiles } from "@/lib/keep/pendingPhotos";
import Link from "next/link";
import type { PhotoLayout } from "@/lib/cardiosense/photo";
import { useLens } from "@/lib/prefs/useLens";

// the camera coach and its model load only when someone asks for the camera
const CameraCoach = dynamic(() => import("@/components/coach").then((m) => m.CameraCoach), {
  ssr: false, loading: () => <p className="feed-cam-wait" role="status">Opening the camera coach…</p>,
});

export interface UploadRequest {
  files: File[];
  fs: number | null;
  units: string | null;
  who: Who;
}

type Units = "" | "mV" | "uV";

function useCheckText() {
  const t = useT();
  return (c: UploadCheck): string | null => {
    if (c.ok) return c.lonely?.length ? t("upload.lonely", { names: c.lonely.join(", ") }) : null;
    switch (c.kind) {
      case "empty": return t("upload.empty");
      case "too_many": return t("upload.tooMany");
      case "image": return t("upload.image");
      case "unsupported": return t("upload.unsupported", { names: (c.names ?? []).join(", ") });
      case "too_large": return t("upload.tooLarge", { mb: c.mb ?? "" });
    }
  };
}

/**
 * Drop or choose the files of one ECG. Checks what the browser can (format, size, a .hea without its data file)
 * before sending; the server has the last word. `askRate` opens the sampling-rate field when the server needs it.
 */
export function Uploader({ start, onSubmit, busy, askRate, askUnits, rateMessage, onWatch, onPhoto }: {
  /** A photo being taken again: who it was for, and whether to open the camera at once. Read when the form first shows. */ start?: { who: Who; camera: boolean } | null;
  onSubmit: (r: UploadRequest) => void; busy: boolean; askRate?: boolean; /** the server can't tell the units: open that choice, and wait for it */ askUnits?: boolean; rateMessage?: string | null;
  /** Watch ECGs (an Apple Health export, Apple ECG CSVs, watch PDFs) go to the watch diary instead. */
  onWatch?: (files: File[]) => void;
  /** A photo, scan or PDF of a paper ECG goes to the photo reader, with the layout the camera coach was sure of. */
  onPhoto?: (file: File, layout: PhotoLayout | null, who: Who) => void;
}) {
  const t = useT();
  const say = useCheckText();
  const [files, setFiles] = useState<File[]>([]);
  const [drag, setDrag] = useState(false);
  const [more, setMore] = useState(false);
  const [fs, setFs] = useState("");
  const [units, setUnits] = useState<Units>("");
  const input = useRef<HTMLInputElement>(null);
  const ids = { rate: useId(), units: useId(), help: useId(), pdf: useId() };
  const [age, setAge] = useState(start?.who.age != null ? String(start.who.age) : ""), [sex, setSex] = useState<Who["sex"]>(start?.who.sex ?? null);
  const said = readAge(age), who: Who = { age: said.years, sex };
  const showMore = more || !!askRate || !!askUnits;
  const [watch, setWatch] = useState(false);
  const [camera, setCamera] = useState(!!start?.camera && !!onPhoto);
  const lens = useLens();
  const cam = useRef<HTMLDivElement>(null), shoot = useRef<HTMLButtonElement>(null), wasOpen = useRef(false);
  // bring the camera into view as it opens, just under the header
  useEffect(() => {
    // the button that was pressed goes away with the change, so keyboard focus follows the camera in and back out
    if (camera) cam.current?.focus({ preventScroll: true });
    else if (wasOpen.current) shoot.current?.focus({ preventScroll: true });
    wasOpen.current = camera;
    if (camera) requestAnimationFrame(() => cam.current?.scrollIntoView?.({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }));
  }, [camera]);
  useEffect(() => {
    let live = true;
    setWatch(false);
    if (onWatch && files.length) void isWatchInput(files).then((w) => { if (live) setWatch(w); });
    return () => { live = false; };
  }, [files, onWatch]);
  // a PDF may be a watch ECG (Kardia, Samsung, Apple) or a printout: we can't tell from outside, so we ask
  const [pdfAs, setPdfAs] = useState<"watch" | "paper" | null>(null);
  useEffect(() => { setPdfAs(null); }, [files]);
  // a file was chosen, or the server asked something: the next step comes into view, just far enough
  const set = useRef<HTMLDivElement>(null), chosen = files.length;
  useEffect(() => {
    if (!chosen) return;
    const f = requestAnimationFrame(() => set.current?.scrollIntoView?.({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }));
    return () => cancelAnimationFrame(f);
  }, [chosen, askRate, askUnits, watch, pdfAs]);
  const askPdf = !!onPhoto && watch && files.every(isPdf);
  const watchMode = watch && (!askPdf || pdfAs === "watch");
  const photoMode = !!onPhoto && !watchMode && (!askPdf || pdfAs === "paper") && files.some(isPhotoFile);
  const photoCheck = photoMode ? checkPhoto(files) : null;
  const check = files.length && !watch && !photoMode ? checkUpload(files) : null;
  const rate = fs.trim() ? Number(fs) : null;
  const rateBad = rate !== null && !(rate > 0 && rate < 100000);

  const add = (list: FileList | null) => {
    if (!list?.length) return;
    setFiles((prev) => {
      const byName = new Map(prev.map((f) => [f.name, f]));
      for (const f of Array.from(list)) byName.set(f.name, f);
      return Array.from(byName.values());
    });
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (watchMode && onWatch && !busy) { onWatch(files); return; }
    if (photoMode) { if (photoCheck?.ok && !busy && !said.bad) onPhoto!(files.find(isPhotoFile)!, null, who); return; }
    if (!check?.ok || rateBad || said.bad || (askUnits && !units) || busy) return;
    onSubmit({ files, fs: rate, units: units || null, who });
  };

  return (
    <form onSubmit={submit} className="feed" aria-describedby={ids.help} data-drag={drag ? "" : undefined} data-has={files.length ? "" : undefined}>
      {camera && onPhoto ? (
        <div ref={cam} className="feed-cam" tabIndex={-1} role="group" aria-label="Camera">
          <div className="feed-cam-in">
            <CameraCoach lens={lens} onClose={() => setCamera(false)} onPhoto={(f, report) => { setCamera(false); onPhoto(f, report.layout, said.bad ? { sex } : who); }} />
          </div>
        </div>
      ) : (
      <div
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); add(e.dataTransfer.files); }}
        className="feed-paper"
      >
        <PaperTrace name="ptbxl00057_norm" quiet={drag || busy} base={0.74} className="feed-trace" />
        <div className="feed-say">
          <p className="feed-drop">{drag ? t("upload.dropping") : t("upload.drop")}</p>
          <p id={ids.help} className="feed-help">{t("upload.formats")}</p>
          <div className="feed-acts">
            <button type="button" className={files.length ? "btn-secondary" : "btn-primary"} onClick={() => input.current?.click()}>{files.length ? "Choose more files" : t("upload.choose")}</button>
            {onPhoto && !files.length && (
              <button ref={shoot} type="button" className="btn-secondary" onClick={() => setCamera(true)}><Camera size={16} aria-hidden /> {t("photo.coach.open")}</button>
            )}
          </div>
        </div>
        <input
          ref={input}
          type="file"
          multiple
          className="sr-only"
          tabIndex={-1}
          aria-label={t("upload.chooseLabel")}
          accept={[...ACCEPTED, ...PHOTO_EXT].join(",")}
          onChange={(e) => { add(e.target.files); e.target.value = ""; }}
        />
      </div>
      )}

      <div className="feed-set" ref={set}>
      {files.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label={t("upload.chosen")}>
          {files.map((f) => (
            <li key={f.name} className="inline-flex max-w-full items-center gap-2 rounded-full border border-line-strong bg-surface py-1 pl-3 pr-1 text-sm">
              <span className="truncate text-ink">{f.name}</span>
              <span className="shrink-0 font-mono text-xs text-ink-3">{f.size < 1e6 ? `${Math.max(1, Math.round(f.size / 1e3))} KB` : `${(f.size / 1e6).toFixed(1)} MB`}</span>
              <button type="button" className="rounded-full p-1 text-ink-3 hover:bg-surface-3 hover:text-ink" aria-label={t("upload.remove", { name: f.name })}
                onClick={() => setFiles((p) => p.filter((x) => x !== f))}>
                <X size={14} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}

      {askPdf && (
        <div className="space-y-2 rounded-sm border border-line bg-surface-2 px-4 py-3 text-sm">
          <p className="font-medium text-ink" id={ids.pdf}>{t("photo.upload.pdfWhich")}</p>
          <div role="radiogroup" aria-labelledby={ids.pdf} className="flex flex-wrap gap-2">
            {(["paper", "watch"] as const).map((k) => (
              <button key={k} type="button" role="radio" aria-checked={pdfAs === k} onClick={() => setPdfAs(k)}
                className={cn("rounded-sm border px-3 py-1.5 text-sm font-medium transition-colors",
                  pdfAs === k ? "border-ink bg-surface text-ink" : "border-line-strong text-ink-2 hover:text-ink")}>
                {t(k === "paper" ? "photo.upload.pdfPaper" : "photo.upload.pdfWatch")}
              </button>
            ))}
          </div>
        </div>
      )}
      {watchMode && <p role="status" className="rounded-sm border border-line bg-surface-2 px-4 py-3 text-sm text-ink-2">{t("watch.read.detected")}</p>}
      {photoMode && photoCheck && (
        photoCheck.ok ? (
          <div role="status" className="space-y-1 rounded-sm border border-line bg-surface-2 px-4 py-3 text-sm">
            <p className="text-ink">{files.some(isPdf) ? t("photo.upload.detectedPdf") : t("photo.upload.detected")}</p>
            <p className="text-ink-2">{t("photo.upload.honest")}</p>
          </div>
        ) : photoCheck.kind === "many" && files.every(isPhotoFile) ? (
          // several printouts: not an error, a different job, which My heart does one after another
          <div role="status" className="space-y-2 rounded-sm border border-line bg-surface-2 px-4 py-3 text-sm">
            <p className="text-ink">{files.length} printouts. This page reads one at a time; My heart can read them all, one after another, and lay them on a timeline by date.</p>
            <Link href="/my-heart/photos" className="btn-primary" onClick={() => setPendingPhotoFiles(files)}>Read all {files.length} into My heart</Link>
          </div>
        ) : (
          <p role="alert" className="rounded-sm border border-[color:var(--heart-line)] bg-heart-soft px-4 py-3 text-sm text-ink">
            {t(photoCheck.kind === "many" ? "photo.upload.many" : photoCheck.kind === "mixed" ? "photo.upload.mixed" : photoCheck.kind === "too_large" ? "photo.upload.tooLarge" : "upload.image")}
          </p>
        )
      )}
      {check && !check.ok && (
        <p role="alert" className="rounded-sm border border-[color:var(--heart-line)] bg-heart-soft px-4 py-3 text-sm text-ink">
          {say(check)}
        </p>
      )}
      {check?.ok && check.lonely?.length ? <p className="text-sm text-unsure">{say(check)}</p> : null}

      {(camera || (files.length > 0 && !watchMode)) && <WhoseHeart age={age} sex={sex ?? null} bad={said.bad} onAge={setAge} onSex={setSex} />}

      {showMore && !photoMode && (
        <div className="grid gap-4 rounded border border-line bg-surface p-4 sm:grid-cols-2">
          {(askRate || askUnits) && rateMessage && <p className="text-sm text-unsure sm:col-span-2">{rateMessage}</p>}
          <div>
            <label htmlFor={ids.rate} className="mb-1.5 block text-sm font-medium text-ink">{t("upload.rate")}</label>
            <input id={ids.rate} className="field font-mono" inputMode="decimal" placeholder={t("upload.ratePlaceholder")} value={fs}
              aria-invalid={rateBad} onChange={(e) => setFs(e.target.value)} autoFocus={askRate} />
            {rateBad && <p className="mt-1 text-xs text-danger">{t("upload.rateBad")}</p>}
          </div>
          <div>
            <p id={ids.units} className="mb-1.5 block text-sm font-medium text-ink">{t("upload.units")}</p>
            <Segmented<Units>
              label={t("upload.units")}
              value={units}
              onChange={setUnits}
              options={[
                { value: "", label: askUnits ? t("upload.unitsPick") : t("upload.unitsAuto") },
                { value: "mV", label: "mV", hint: t("upload.unitsMv") },
                { value: "uV", label: "µV", hint: t("upload.unitsUv") },
              ]}
            />
          </div>
        </div>
      )}

      <div className="flex flex-col-reverse items-stretch gap-3 sm:flex-row-reverse sm:items-center sm:justify-end sm:gap-7">
        {!askRate && !askUnits && !photoMode ? (
          <button type="button" className="text-left text-sm text-ink-2 underline-offset-4 hover:text-ink hover:underline" aria-expanded={showMore} onClick={() => setMore((m) => !m)}>
            {showMore ? t("upload.moreClose") : t("upload.moreOpen")}
          </button>
        ) : <span />}
        <button type="submit" className="btn-primary" hidden={!files.length && !askRate && !showMore} disabled={busy || said.bad || (askUnits && !photoMode && !watchMode && !units) || (askPdf && !pdfAs) || (photoMode ? !photoCheck?.ok : !watchMode && (!check?.ok || rateBad))}>
          {busy ? t("upload.reading") : watchMode ? t("watch.read.go") : photoMode ? t("photo.upload.go") : t("upload.read")}
        </button>
      </div>
      </div>
    </form>
  );
}

"use client";
import { useEffect, useId, useRef, useState } from "react";
import { FileUp, X } from "lucide-react";
import { ACCEPTED, checkUpload, type UploadCheck } from "@/lib/cardiosense/reading";
import { Segmented } from "@/components/ui/Segmented";
import { useT } from "@/lib/i18n/useT";
import { cn } from "@/lib/utils";
import { isWatchInput } from "@/lib/watch/importer";

export interface UploadRequest {
  files: File[];
  fs: number | null;
  units: string | null;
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
export function Uploader({ onSubmit, busy, askRate, rateMessage, onWatch }: {
  onSubmit: (r: UploadRequest) => void; busy: boolean; askRate?: boolean; rateMessage?: string | null;
  /** Watch ECGs (an Apple Health export, Apple ECG CSVs, watch PDFs) go to the watch diary instead. */
  onWatch?: (files: File[]) => void;
}) {
  const t = useT();
  const say = useCheckText();
  const [files, setFiles] = useState<File[]>([]);
  const [drag, setDrag] = useState(false);
  const [more, setMore] = useState(false);
  const [fs, setFs] = useState("");
  const [units, setUnits] = useState<Units>("");
  const input = useRef<HTMLInputElement>(null);
  const ids = { rate: useId(), units: useId(), help: useId() };
  const showMore = more || !!askRate;
  const [watch, setWatch] = useState(false);
  useEffect(() => {
    let live = true;
    setWatch(false);
    if (onWatch && files.length) void isWatchInput(files).then((w) => { if (live) setWatch(w); });
    return () => { live = false; };
  }, [files, onWatch]);
  const check = files.length && !watch ? checkUpload(files) : null;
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
    if (watch && onWatch && !busy) { onWatch(files); return; }
    if (!check?.ok || rateBad || busy) return;
    onSubmit({ files, fs: rate, units: units || null });
  };

  return (
    <form onSubmit={submit} className="space-y-4" aria-describedby={ids.help}>
      <div
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); add(e.dataTransfer.files); }}
        className={cn(
          "relative flex flex-col items-center justify-center rounded-[14px] border-2 border-dashed px-6 py-10 text-center transition-colors",
          drag ? "border-heart bg-heart-soft" : "border-line-strong bg-surface hover:border-ink-3",
        )}
      >
        <FileUp size={28} className={cn("mb-3", drag ? "text-heart" : "text-ink-3")} aria-hidden />
        <p className="font-medium text-ink">{drag ? t("upload.dropping") : t("upload.drop")}</p>
        <p id={ids.help} className="mt-1 max-w-md text-sm text-ink-2">{t("upload.formats")}</p>
        <button type="button" className="btn-secondary mt-4" onClick={() => input.current?.click()}>{t("upload.choose")}</button>
        <input
          ref={input}
          type="file"
          multiple
          className="sr-only"
          tabIndex={-1}
          aria-label={t("upload.chooseLabel")}
          accept={[...ACCEPTED, ".png", ".jpg", ".jpeg", ".pdf", ".heic"].join(",")}
          onChange={(e) => { add(e.target.files); e.target.value = ""; }}
        />
      </div>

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

      {watch && <p role="status" className="rounded-[10px] border border-line bg-surface-2 px-4 py-3 text-sm text-ink-2">{t("watch.read.detected")}</p>}
      {check && !check.ok && (
        <p role="alert" className={cn("rounded-[10px] px-4 py-3 text-sm",
          check.kind === "image" ? "border border-line-strong bg-surface-2 text-ink-2" : "border border-[color:var(--heart-line)] bg-heart-soft text-ink")}>
          {check.kind === "image" && <span className="chip mr-2 align-[1px]">{t("upload.planned")}</span>}
          {say(check)}
        </p>
      )}
      {check?.ok && check.lonely?.length ? <p className="text-sm text-unsure">{say(check)}</p> : null}

      {showMore && (
        <div className="grid gap-4 rounded-[14px] border border-line bg-surface p-4 sm:grid-cols-2">
          {askRate && rateMessage && <p className="text-sm text-unsure sm:col-span-2">{rateMessage}</p>}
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
                { value: "", label: t("upload.unitsAuto") },
                { value: "mV", label: "mV", hint: t("upload.unitsMv") },
                { value: "uV", label: "µV", hint: t("upload.unitsUv") },
              ]}
            />
          </div>
        </div>
      )}

      <div className="flex flex-col-reverse items-stretch gap-3 sm:flex-row sm:items-center sm:justify-between">
        {!askRate ? (
          <button type="button" className="text-left text-sm text-ink-2 underline-offset-4 hover:text-ink hover:underline" aria-expanded={showMore} onClick={() => setMore((m) => !m)}>
            {showMore ? t("upload.moreClose") : t("upload.moreOpen")}
          </button>
        ) : <span />}
        <button type="submit" className="btn-primary" disabled={busy || (!watch && (!check?.ok || rateBad))}>
          {busy ? t("upload.reading") : watch ? t("watch.read.go") : t("upload.read")}
        </button>
      </div>
    </form>
  );
}

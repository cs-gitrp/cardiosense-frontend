"use client";
import { useId, useRef, useState } from "react";
import { FileUp, X } from "lucide-react";
import { ACCEPTED, checkUpload } from "@/lib/cardiosense/reading";
import { cn } from "@/lib/utils";

export interface UploadRequest {
  files: File[];
  fs: number | null;
  units: string | null;
}

/**
 * Drop or choose the files of one ECG. Checks what the browser can (format, size, a .hea without its data file)
 * before sending; the server has the last word. `askRate` opens the sampling-rate field when the server needs it.
 */
export function Uploader({ onSubmit, busy, askRate, rateMessage }: {
  onSubmit: (r: UploadRequest) => void; busy: boolean; askRate?: boolean; rateMessage?: string | null;
}) {
  const [files, setFiles] = useState<File[]>([]);
  const [drag, setDrag] = useState(false);
  const [more, setMore] = useState(false);
  const [fs, setFs] = useState("");
  const [units, setUnits] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const ids = { rate: useId(), units: useId(), help: useId() };
  const showMore = more || !!askRate;
  const check = files.length ? checkUpload(files) : null;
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
          "relative flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition",
          drag ? "border-accent bg-accent-soft" : "border-border-dark bg-surface-2/60 hover:border-text-subtle",
        )}
      >
        <FileUp size={28} className={cn("mb-3", drag ? "text-accent" : "text-text-subtle")} aria-hidden />
        <p className="font-medium text-text">Drop the ECG files here</p>
        <p id={ids.help} className="mt-1 max-w-md text-sm text-text-muted">
          WFDB (.hea with its .dat or .mat, or a .zip), CSV/TSV/TXT, JSON, NumPy .npy, EDF, or an Apple Watch export. Up to 25 MB.
        </p>
        <button type="button" className="btn-secondary mt-4" onClick={() => input.current?.click()}>
          Choose files
        </button>
        <input
          ref={input}
          type="file"
          multiple
          className="sr-only"
          tabIndex={-1}
          aria-label="Choose ECG files"
          accept={[...ACCEPTED, ".png", ".jpg", ".jpeg", ".pdf", ".heic"].join(",")}
          onChange={(e) => { add(e.target.files); e.target.value = ""; }}
        />
      </div>

      {files.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="Chosen files">
          {files.map((f) => (
            <li key={f.name} className="inline-flex max-w-full items-center gap-2 rounded-full border border-border-dark bg-surface py-1 pl-3 pr-1 text-sm">
              <span className="truncate text-text">{f.name}</span>
              <span className="shrink-0 font-mono text-xs text-text-subtle">{f.size < 1e6 ? `${Math.max(1, Math.round(f.size / 1e3))} KB` : `${(f.size / 1e6).toFixed(1)} MB`}</span>
              <button
                type="button"
                className="rounded-full p-1 text-text-subtle hover:bg-surface-3 hover:text-text"
                aria-label={`Remove ${f.name}`}
                onClick={() => setFiles((p) => p.filter((x) => x !== f))}
              >
                <X size={14} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}

      {check && !check.ok && (
        <p role="alert" className={cn("rounded-xl px-4 py-3 text-sm", check.kind === "image" ? "border border-sky-200 bg-sky-50/70 text-text-muted" : "border border-rose-200 bg-rose-50/60 text-text")}>
          {check.kind === "image" && <span className="mr-1.5 rounded-full bg-sky-100 px-2 py-0.5 text-xs font-medium text-sky-800">Planned</span>}
          {check.message}
        </p>
      )}
      {check?.ok && check.warning && <p className="text-sm text-[var(--call-unsure-ink)]">{check.warning}</p>}

      {!askRate && (
        <button type="button" className="text-sm text-text-muted underline-offset-4 hover:text-text hover:underline" aria-expanded={showMore} onClick={() => setMore((m) => !m)}>
          {showMore ? "Hide" : "My file doesn't say its sampling rate or units"}
        </button>
      )}
      {showMore && (
        <div className="grid gap-4 rounded-2xl border border-border bg-surface p-4 sm:grid-cols-2">
          {askRate && rateMessage && <p className="text-sm text-[var(--call-unsure-ink)] sm:col-span-2">{rateMessage}</p>}
          <div>
            <label htmlFor={ids.rate} className="mb-1.5 block text-sm font-medium text-text">Sampling rate (Hz)</label>
            <input
              id={ids.rate}
              className="field font-mono"
              inputMode="decimal"
              placeholder="for example 500"
              value={fs}
              aria-invalid={rateBad}
              onChange={(e) => setFs(e.target.value)}
              autoFocus={askRate}
            />
            {rateBad && <p className="mt-1 text-xs text-rose-700">A positive number of samples per second, such as 250 or 500.</p>}
          </div>
          <div>
            <label htmlFor={ids.units} className="mb-1.5 block text-sm font-medium text-text">Units of the values</label>
            <select id={ids.units} className="field" value={units} onChange={(e) => setUnits(e.target.value)}>
              <option value="">As the file says (or millivolts)</option>
              <option value="mV">Millivolts (mV)</option>
              <option value="uV">Microvolts (µV)</option>
            </select>
          </div>
        </div>
      )}

      <button type="submit" className="btn-primary w-full sm:w-auto" disabled={busy || !check?.ok || rateBad}>
        {busy ? "Reading…" : "Read this ECG"}
      </button>
    </form>
  );
}

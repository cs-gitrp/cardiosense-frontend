"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, FileUp, Lock, Plus, Send, X } from "lucide-react";
import { Dialog } from "@/components/keep/Dialog";
import { NameForm, ProfileChoice } from "@/components/keep/Profiles";
import { mutate, useProfileName } from "@/components/keep/useKeep";
import { ErrorState } from "@/components/system/States";
import { getWatchModel, postWatchFiles } from "@/lib/cardiosense/client";
import { formatBytes } from "@/lib/keep/store";
import type { Profile } from "@/lib/keep/types";
import { useT } from "@/lib/i18n/useT";
import { ImportStopped, planBatches, prepare, sendBatches, type Prepared, type SendFile } from "@/lib/watch/importer";
import { beatTestOf } from "@/lib/watch/strip";
import type { BeatTest, WatchModelCard, WatchResponse } from "@/lib/watch/types";
import { cn } from "@/lib/utils";

type Phase =
  | { kind: "pick" }
  | { kind: "looking"; name: string; done: number; total: number }
  | { kind: "ready"; prep: Prepared }
  | { kind: "sending"; prep: Prepared; batch: number; batches: number; done: number; total: number }
  | { kind: "stopped"; prep: Prepared; error: unknown; next: number; batches: number }
  | { kind: "done"; prep: Prepared };

interface Tally { added: number; replaced: number; errors: { file: string; error: string }[]; firstId: string | null }
const EMPTY: Tally = { added: 0, replaced: 0, errors: [], firstId: null };

/**
 * Pick a person and the watch files, see exactly what will be sent, send in batches with progress, save each
 * batch's strips in this browser as it comes back. Stopped imports resume from the batch that failed.
 */
export function ImportPanel({ profiles, profileId, onProfile, initialFiles, fromRead = false, post = postWatchFiles, card = getWatchModel }: {
  profiles: Profile[]; profileId: string; onProfile: (id: string) => void; initialFiles?: File[] | null; fromRead?: boolean;
  post?: (files: File[]) => Promise<WatchResponse>; card?: () => Promise<WatchModelCard>;
}) {
  const t = useT();
  const name = useProfileName();
  const [files, setFiles] = useState<File[]>(initialFiles ?? []);
  const [phase, setPhase] = useState<Phase>({ kind: "pick" });
  const [tally, setTally] = useState<Tally>(EMPTY);
  const [drag, setDrag] = useState(false);
  const [adding, setAdding] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const batchesRef = useRef<SendFile[][]>([]);
  const beatTest = useRef<BeatTest | null | undefined>(undefined);
  const person = profiles.find((p) => p.id === profileId) ?? profiles[0];
  const who = name(person);
  const busy = phase.kind === "looking" || phase.kind === "sending";

  // look inside what was chosen (zips: their index and ECG folder only) whenever the choice changes
  useEffect(() => {
    let live = true;
    if (!files.length) { setPhase({ kind: "pick" }); return; }
    setPhase({ kind: "looking", name: files[0].name, done: 0, total: 0 });
    prepare(files, { onZip: (n, done, total) => { if (live) setPhase({ kind: "looking", name: n, done, total }); } })
      .then((prep) => { if (live) setPhase({ kind: "ready", prep }); })
      .catch((error) => { if (live) setPhase({ kind: "stopped", prep: { send: [], skipped: [], zips: [] }, error, next: 0, batches: 0 }); });
    return () => { live = false; };
  }, [files]);

  const add = (list: FileList | null) => {
    if (!list?.length) return;
    setTally(EMPTY);
    setFiles((prev) => {
      const byName = new Map(prev.map((f) => [f.name, f]));
      for (const f of Array.from(list)) byName.set(f.name, f);
      return Array.from(byName.values());
    });
  };

  const run = async (prep: Prepared, from: number) => {
    if (from === 0) {
      batchesRef.current = planBatches(prep.send);
      setTally(EMPTY);
    }
    const batches = batchesRef.current;
    if (beatTest.current === undefined) beatTest.current = await card().then(beatTestOf).catch(() => null);
    const total = prep.send.length;
    const sentBefore = batches.slice(0, from).reduce((n, b) => n + b.length, 0);
    setPhase({ kind: "sending", prep, batch: from + 1, batches: batches.length, done: sentBefore, total });
    try {
      let done = sentBefore;
      await sendBatches(batches, post, async (i, r) => {
        const saved = r.strips.length ? await mutate((s) => s.saveStrips(person.id, r.strips, beatTest.current ?? null)) : { added: 0, replaced: 0, ids: [] };
        done += batches[i].length;
        setTally((x) => ({ added: x.added + saved.added, replaced: x.replaced + saved.replaced, errors: [...x.errors, ...r.errors], firstId: x.firstId ?? saved.ids[0] ?? null }));
        setPhase({ kind: "sending", prep, batch: Math.min(i + 2, batches.length), batches: batches.length, done, total });
      }, from);
      setPhase({ kind: "done", prep });
    } catch (e) {
      const stop = e instanceof ImportStopped ? e : new ImportStopped(e, from);
      setPhase({ kind: "stopped", prep, error: stop.cause, next: stop.next, batches: batches.length });
    }
  };

  const prep = phase.kind === "ready" || phase.kind === "sending" || phase.kind === "stopped" || phase.kind === "done" ? phase.prep : null;
  const size = prep ? prep.send.reduce((n, s) => n + s.size, 0) : 0;
  const nBatches = prep ? planBatches(prep.send).length : 0;
  const saved = tally.added + tally.replaced;
  const diary = `/my-heart/watch?p=${encodeURIComponent(person.id)}`;

  return (
    <div className="space-y-5">
      {fromRead && <p className="rounded-[10px] border border-line bg-surface-2 px-4 py-3 text-sm text-ink-2">{t("watch.import.fromRead")}</p>}

      <section className="space-y-2" aria-labelledby="wi-who">
        <h2 id="wi-who" className="font-display text-lg font-semibold text-ink">{t("watch.import.who")}</h2>
        <div className="flex flex-wrap items-center gap-2">
          <ProfileChoice profiles={profiles} value={person.id} onChange={(id) => { if (!busy) onProfile(id); }} label={t("watch.import.who")} />
          <button type="button" className="btn-ghost !px-3 !py-1.5" disabled={busy} onClick={() => setAdding(true)}><Plus size={15} aria-hidden /> {t("watch.import.addPerson")}</button>
        </div>
      </section>

      <div
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); if (!busy) add(e.dataTransfer.files); }}
        className={cn("flex flex-col items-center justify-center rounded-[14px] border-2 border-dashed px-6 py-8 text-center transition-colors",
          drag ? "border-heart bg-heart-soft" : "border-line-strong bg-surface")}>
        <FileUp size={26} className={cn("mb-2", drag ? "text-heart" : "text-ink-3")} aria-hidden />
        <p className="font-medium text-ink">{drag ? t("watch.import.dropping") : t("watch.import.drop")}</p>
        <p className="mt-1 max-w-md text-sm text-ink-2">{t("watch.import.intro")}</p>
        <button type="button" className="btn-secondary mt-4" disabled={busy} onClick={() => input.current?.click()}>{t("watch.import.choose")}</button>
        <input ref={input} type="file" multiple className="sr-only" tabIndex={-1} aria-label={t("watch.import.chooseLabel")} accept=".zip,.csv,.pdf"
          onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
        <p className="mt-3 max-w-md text-xs text-ink-3">{t("watch.import.howApple")}</p>
      </div>

      {files.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label={t("upload.chosen")}>
          {files.map((f) => (
            <li key={f.name} className="inline-flex max-w-full items-center gap-2 rounded-full border border-line-strong bg-surface py-1 pl-3 pr-1 text-sm">
              <span className="truncate text-ink">{f.name}</span>
              <span className="shrink-0 font-mono text-xs text-ink-3">{formatBytes(f.size)}</span>
              <button type="button" disabled={busy} className="rounded-full p-1 text-ink-3 hover:bg-surface-3 hover:text-ink" aria-label={t("watch.import.remove", { name: f.name })}
                onClick={() => { setTally(EMPTY); setFiles((p) => p.filter((x) => x !== f)); }}>
                <X size={14} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}

      {phase.kind === "looking" && (
        <p role="status" className="text-sm text-ink-2">{t("watch.import.looking", { name: phase.name, done: phase.done, total: phase.total })}</p>
      )}

      {prep && (
        <section className="panel space-y-3 p-5" aria-labelledby="wi-sent" data-testid="what-is-sent">
          <h2 id="wi-sent" className="flex items-center gap-2 font-display text-lg font-semibold text-ink"><Lock size={16} className="text-ink-3" aria-hidden /> {t("watch.import.sentTitle")}</h2>
          {prep.send.length === 0 ? <p className="text-sm text-ink-2">{t("watch.import.nothing")}</p> : (
            <ul className="space-y-1.5 text-sm text-ink-2">
              {prep.zips.filter((z) => z.ecg > 0).map((z) => (
                <li key={z.name}>
                  {t("watch.import.sentZip", { name: z.name, n: z.ecg })}
                  {z.apple && <span className="block text-ink-3">{t("watch.import.sentZipKept", { m: z.other })}</span>}
                </li>
              ))}
              {prep.send.filter((s) => !prep.zips.some((z) => z.name === s.from)).map((s) => <li key={s.name}>{t("watch.import.sentLoose", { name: s.name })}</li>)}
              <li className="pt-1 font-medium text-ink">
                {nBatches > 1 ? t("watch.import.sentTotal", { n: prep.send.length, size: formatBytes(size), b: nBatches }) : t("watch.import.sentTotalOne", { n: prep.send.length, size: formatBytes(size) })}
              </li>
            </ul>
          )}
          {prep.skipped.length > 0 && (
            <div>
              <h3 className="label-mono mb-1">{t("watch.import.skippedTitle")}</h3>
              <ul className="space-y-0.5 text-sm text-ink-2">{prep.skipped.map((s) => <li key={s.name} className="break-words">{s.name}: {t(`watch.import.why.${s.why}`)}</li>)}</ul>
            </div>
          )}
          {phase.kind === "ready" && prep.send.length > 0 && (
            <button type="button" className="btn-primary" onClick={() => void run(prep, 0)}><Send size={15} aria-hidden /> {t("watch.import.send", { name: who })}</button>
          )}
        </section>
      )}

      {phase.kind === "sending" && (
        <div role="status" className="panel space-y-2 p-5">
          <p className="font-medium text-ink">{t("watch.import.sending", { i: phase.batch, n: phase.batches })}</p>
          <div className="h-2 overflow-hidden rounded-full bg-surface-3" aria-hidden>
            <div className="h-full rounded-full bg-heart transition-[width]" style={{ width: `${Math.round((phase.done / Math.max(1, phase.total)) * 100)}%` }} />
          </div>
          <p className="text-sm text-ink-2">{t("watch.import.progress", { done: phase.done, total: phase.total })}</p>
        </div>
      )}

      {phase.kind === "stopped" && (
        <ErrorState error={phase.error} onRetry={prep && prep.send.length ? () => void run(prep, phase.next) : undefined}>
          {phase.batches > 0 && <p className="w-full text-sm text-ink-2">{t("watch.import.stopped", { done: phase.next, total: phase.batches })}</p>}
        </ErrorState>
      )}

      {(phase.kind === "done" || (phase.kind === "stopped" && saved > 0)) && (
        <section role="status" className="panel space-y-3 p-5" data-testid="import-done">
          {saved > 0 ? (
            <p className="flex items-start gap-2 font-medium text-ink"><Check size={18} className="mt-0.5 shrink-0 text-ok" aria-hidden />
              {saved === 1 ? t("watch.import.doneOne", { name: who }) : t("watch.import.done", { n: saved, name: who })}</p>
          ) : <p className="font-medium text-ink">{t("watch.import.noneRead")}</p>}
          {tally.replaced > 0 && <p className="text-sm text-ink-2">{t("watch.import.replaced", { n: tally.replaced })}</p>}
          {tally.errors.length > 0 && (
            <div>
              <h3 className="label-mono mb-1">{t("watch.import.fileErrors")}</h3>
              <ul className="space-y-0.5 text-sm text-ink-2">{tally.errors.map((e, i) => <li key={i} className="break-words">{e.file ? `${e.file}: ` : ""}{e.error}</li>)}</ul>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            {saved > 0 && <Link href={diary} className="btn-primary">{person.self && person.name === "Me" ? t("watch.import.openDiarySelf") : t("watch.import.openDiary", { name: who })} <ArrowRight size={15} aria-hidden /></Link>}
            <button type="button" className="btn-secondary" onClick={() => { setFiles([]); setTally(EMPTY); }}>{t("watch.import.another")}</button>
          </div>
        </section>
      )}

      {adding && (
        <Dialog title={t("keep.profiles.addTitle")} onClose={() => setAdding(false)}>
          <NameForm submitLabel={t("keep.profiles.addConfirm")} onCancel={() => setAdding(false)}
            onSubmit={async (n) => { const p = await mutate((s) => s.addProfile(n)); setAdding(false); onProfile(p.id); }} />
        </Dialog>
      )}
    </div>
  );
}

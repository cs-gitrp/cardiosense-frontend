"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, HeartPulse, Plus } from "lucide-react";
import { askToPersist } from "@/lib/keep/client";
import type { Analysis } from "@/lib/cardiosense/types";
import type { KeptPhoto, Profile, ReadingMeta, ReadingSource } from "@/lib/keep/types";
import { photoBytesLabel, type DateChoice } from "@/lib/cardiosense/photo";
import { useT } from "@/lib/i18n/useT";
import { Dialog } from "./Dialog";
import { NameForm, ProfileChoice } from "./Profiles";
import { SymptomEditor } from "./Symptoms";
import { formatDay, mutate, todayIso, useKeepQuery, useProfileName } from "./useKeep";

type Step = { k: "closed" } | { k: "choose" } | { k: "add" } | { k: "saved"; meta: ReadingMeta; profile: Profile };

/** The picture as a data URL, to keep it on this device. */
export function fileToKept(file: File): Promise<KeptPhoto> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve({ dataUrl: String(r.result), type: file.type || "application/octet-stream", name: file.name, bytes: file.size });
    r.onerror = () => reject(r.error ?? new Error("read failed"));
    r.readAsDataURL(file);
  });
}

/** "Save to My heart" for the reading on screen: choose whose it is, save, then note how it felt. A photo reading
 * brings its printed date (asked when day and month could be either way round) and can keep its picture. */
export function SaveToKeep({ analysis, title, source, photo }: {
  analysis: Analysis; title: string; source: ReadingSource;
  photo?: { file: File | null; date: DateChoice | null };
}) {
  const t = useT();
  const name = useProfileName();
  const [step, setStep] = useState<Step>({ k: "closed" });
  const [saved, setSaved] = useState<ReadingMeta | null>(null);
  const [pick, setPick] = useState<string | null>(null);
  const [date, setDate] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(false);
  const [keepPhoto, setKeepPhoto] = useState(false);
  const open = step.k !== "closed";
  const printed = photo?.date ?? null;
  // the printed date fills the field when the dialog opens; an ambiguous one waits for the person's answer
  useEffect(() => { if (step.k === "choose" && printed && !date) setDate(printed.other ? "" : printed.iso); }, [step.k, printed]); // eslint-disable-line react-hooks/exhaustive-deps
  const q = useKeepQuery((s) => s.profiles(), [open]);
  const profiles = q.state === "ready" ? q.data : [];

  // a different reading on screen is a different save
  useEffect(() => { setSaved(null); setStep({ k: "closed" }); }, [analysis]);
  useEffect(() => { if (!pick && profiles.length) setPick(profiles[0].id); }, [profiles, pick]);

  const save = async () => {
    const profile = profiles.find((p) => p.id === pick);
    if (!profile) return;
    setBusy(true);
    setErr(false);
    try {
      const kept = keepPhoto && photo?.file ? await fileToKept(photo.file) : null;
      const meta = await mutate((s) => s.save({ analysis, title, source, profileId: profile.id, recordedAt: date || null, photo: kept }));
      askToPersist();
      setSaved(meta);
      setStep({ k: "saved", meta, profile });
    } catch {
      setErr(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {saved ? (
        <Link href={`/my-heart/r/${saved.id}`} className="btn-secondary">
          <Check size={15} aria-hidden className="text-heart" /> {t("keep.save.savedButton")}
        </Link>
      ) : (
        <button type="button" className="btn-primary" onClick={() => setStep({ k: "choose" })}>
          <HeartPulse size={15} aria-hidden /> {t("keep.save.button")}
        </button>
      )}

      {step.k === "choose" && (
        <Dialog title={t("keep.save.title")} onClose={() => setStep({ k: "closed" })}>
          <div className="space-y-4">
            <div className="space-y-2">
              <p className="text-sm font-medium text-ink" id="keep-whose">{t("keep.save.whose")}</p>
              {q.state === "ready" && <ProfileChoice profiles={profiles} value={pick} onChange={setPick} label={t("keep.save.whose")} />}
              <button type="button" className="inline-flex items-center gap-1.5 text-sm font-medium text-heart hover:underline" onClick={() => setStep({ k: "add" })}>
                <Plus size={14} aria-hidden /> {t("keep.profiles.add")}
              </button>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="keep-date" className="block text-sm font-medium text-ink">{t("keep.save.recorded")}</label>
              {printed && (
                <div className="space-y-1.5 text-sm">
                  <p className="text-ink-2">{t("photo.keep.printedDate", { text: printed.text })}</p>
                  {printed.other && (
                    <div role="radiogroup" aria-label={t("photo.keep.whichDate", { a: formatDay(printed.iso), b: formatDay(printed.other) })} className="flex flex-wrap gap-2">
                      <span className="w-full text-ink">{t("photo.keep.whichDate", { a: formatDay(printed.iso), b: formatDay(printed.other) })}</span>
                      {[printed.iso, printed.other].map((d) => (
                        <button key={d} type="button" role="radio" aria-checked={date === d} onClick={() => setDate(d)}
                          className={date === d ? "chip border-ink bg-surface-2 text-ink" : "chip hover:border-line-strong"}>
                          {formatDay(d)}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
              <input id="keep-date" type="date" className="field max-w-[12rem]" value={date} max={todayIso()} onChange={(e) => setDate(e.target.value)} />
            </div>
            {photo?.file && (
              <div className="space-y-1">
                <label className="flex cursor-pointer items-start gap-2 text-sm text-ink">
                  <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[color:var(--heart)]" checked={keepPhoto} onChange={(e) => setKeepPhoto(e.target.checked)} />
                  <span>{t("photo.keep.keepPhoto", { size: photoBytesLabel(photo.file.size) })}</span>
                </label>
                <p className="pl-6 text-xs text-ink-3">{keepPhoto ? t("photo.keep.notInExport") : t("photo.keep.keepPhotoHint")}</p>
              </div>
            )}
            {err && <p role="alert" className="text-sm text-heart">{t("keep.save.failed")}</p>}
            {q.state === "ready" && !q.persistent && <p className="text-xs text-ink-3">{t("keep.memoryOnly")}</p>}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className="text-xs text-ink-3">{t("keep.save.private")}</span>
              <button type="button" className="btn-primary" disabled={busy || !pick} onClick={() => void save()}>
                {busy ? t("keep.save.saving") : t("keep.save.confirm", { name: name(profiles.find((p) => p.id === pick)) })}
              </button>
            </div>
          </div>
        </Dialog>
      )}

      {step.k === "add" && (
        <Dialog title={t("keep.profiles.addTitle")} onClose={() => setStep({ k: "choose" })}>
          <NameForm submitLabel={t("keep.profiles.addConfirm")} onCancel={() => setStep({ k: "choose" })}
            onSubmit={async (n) => {
              const p = await mutate((s) => s.addProfile(n));
              setPick(p.id);
              setStep({ k: "choose" });
            }} />
        </Dialog>
      )}

      {step.k === "saved" && (
        <Dialog title={step.profile.self ? t("keep.save.doneSelf") : t("keep.save.done", { name: name(step.profile) })}
          onClose={() => setStep({ k: "closed" })} className="max-w-lg">
          <div className="space-y-4">
            <div>
              <p className="font-medium text-ink">{t("keep.save.feltTitle")}</p>
              <p className="text-sm text-ink-3">{t("keep.save.feltHint")}</p>
            </div>
            <SymptomEditor key={step.meta.id} heading={false} note={step.meta.note}
              onSave={(tags, text) => mutate((s) => s.setNote(step.meta.id, tags, text))} />
            <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
              <Link href={`/my-heart/r/${step.meta.id}`} className="btn-secondary">{t("keep.save.open")}</Link>
              <button type="button" className="btn-primary" onClick={() => setStep({ k: "closed" })}>{t("keep.save.close")}</button>
            </div>
          </div>
        </Dialog>
      )}
    </>
  );
}

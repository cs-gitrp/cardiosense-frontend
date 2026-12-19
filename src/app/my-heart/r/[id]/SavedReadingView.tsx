"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, FileDown, GitCompare, Trash2 } from "lucide-react";
import { Dialog } from "@/components/keep/Dialog";
import { ProfileChoice } from "@/components/keep/Profiles";
import { EmergencyHelp, SymptomChips, SymptomEditor } from "@/components/keep/Symptoms";
import { useWhen } from "@/components/keep/Timeline";
import { formatDay, mutate, todayIso, useKeepQuery, useProfileName } from "@/components/keep/useKeep";
import { ReadingView } from "@/components/reading/ReadingView";
import { Working } from "@/components/system/States";
import { needsEmergency } from "@/lib/keep/store";
import { forgetQuestions } from "@/lib/guide/questions";
import { useT } from "@/lib/i18n/useT";
import { photoBytesLabel } from "@/lib/cardiosense/photo";

export default function SavedReadingView({ id }: { id: string }) {
  const t = useT();
  const name = useProfileName();
  const when = useWhen();
  const router = useRouter();
  const q = useKeepQuery(async (s) => {
    const r = await s.reading(id);
    if (!r) return null;
    return { ...r, profiles: await s.profiles(), others: (await s.readings(r.meta.profileId)).filter((x) => x.id !== id) };
  }, [id]);
  const [ask, setAsk] = useState(false);

  if (q.state === "loading") return <Working label={t("keep.reading.loading")} />;
  if (q.state === "error" || !q.data) {
    return (
      <div className="panel mx-auto max-w-2xl p-8">
        <h1 className="display-m text-ink">{t("keep.reading.notFound")}</h1>
        <p className="mt-2 text-ink-2">{t("keep.reading.notFoundBody")}</p>
        <Link href="/my-heart" className="btn-primary mt-5"><ArrowLeft size={15} aria-hidden /> {t("keep.reading.back")}</Link>
      </div>
    );
  }
  const { meta, analysis, profiles, others, photo } = q.data;
  const profile = profiles.find((p) => p.id === meta.profileId);

  return (
    <div className="space-y-6">
      {needsEmergency(meta.note?.tags, meta.note?.text) && <EmergencyHelp />}
      <Link href={`/my-heart?p=${meta.profileId}`} className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-2 hover:text-heart">
        <ArrowLeft size={15} aria-hidden /> {t("keep.reading.back")}
      </Link>

      <ReadingView
        analysis={analysis}
        title={meta.title}
        guide={{ savedId: meta.id }}
        photoSrc={photo && !photo.type.includes("pdf") ? photo.dataUrl : null}
        badge={
          <div className="mb-2 space-y-1.5">
            <p className="text-sm text-ink-2">{t("keep.reading.savedIn", { name: name(profile), date: formatDay(meta.savedAt) })}{meta.recordedAt ? ` · ${when(meta)}` : ""}</p>
            <SymptomChips note={meta.note} />
          </div>
        }
        actions={
          <>
            <Link href={`/my-heart/r/${meta.id}/print`} className="btn-primary"><FileDown size={15} aria-hidden /> {t("keep.reading.pdf")}</Link>
            {others.length > 0 && (
              <Link href={`/my-heart/compare?a=${others[0].id}&b=${meta.id}`} className="btn-secondary"><GitCompare size={15} aria-hidden /> {t("keep.reading.compare")}</Link>
            )}
            <button type="button" className="btn-secondary" onClick={() => setAsk(true)}><Trash2 size={15} aria-hidden /> {t("keep.reading.delete")}</button>
          </>
        }
      />

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="panel p-5" aria-label={t("keep.symptoms.title")}>
          <SymptomEditor key={meta.id} note={meta.note} emergencyAtStart={false} onSave={(tags, text) => mutate((s) => s.setNote(meta.id, tags, text))} />
        </section>
        <section className="panel space-y-5 p-5">
          <div className="space-y-1.5">
            <label htmlFor="keep-rec" className="block font-display text-lg font-semibold text-ink">{t("keep.reading.recordedLabel")}</label>
            <p className="text-sm text-ink-2">{t("keep.reading.recordedHint")}</p>
            <div className="flex flex-wrap items-center gap-2">
              <input id="keep-rec" type="date" className="field max-w-[12rem]" max={todayIso()} defaultValue={meta.recordedAt ?? ""}
                onChange={(e) => { if (!e.target.value || /^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) void mutate((s) => s.setRecordedAt(meta.id, e.target.value || null)); }} />
              {meta.recordedAt && (
                <button type="button" className="btn-ghost" onClick={() => {
                  const el = document.getElementById("keep-rec") as HTMLInputElement | null;
                  if (el) el.value = "";
                  void mutate((s) => s.setRecordedAt(meta.id, null));
                }}>{t("keep.reading.clearDate")}</button>
              )}
            </div>
          </div>
          {meta.photoBytes != null && photo && (
            <div className="space-y-1.5">
              <p className="font-display text-lg font-semibold text-ink">{t("photo.keep.kept")}</p>
              <p className="text-sm text-ink-2">{photo.name} · {photoBytesLabel(meta.photoBytes)}. {t("photo.keep.notInExport")}</p>
              <button type="button" className="btn-ghost" onClick={() => void mutate((s) => s.forgetPhoto(meta.id))}>{t("photo.keep.remove")}</button>
            </div>
          )}
          {profiles.length > 1 && (
            <div className="space-y-1.5">
              <p className="font-display text-lg font-semibold text-ink">{t("keep.reading.move")}</p>
              <ProfileChoice profiles={profiles} value={meta.profileId} label={t("keep.reading.move")} onChange={(p) => void mutate((s) => s.moveReading(meta.id, p))} />
            </div>
          )}
          <div className="space-y-1.5">
            <p className="font-display text-lg font-semibold text-ink">{t("keep.reading.compareWith")}</p>
            {others.length === 0 ? (
              <p className="text-sm text-ink-2">{t("keep.reading.compareNone", { name: name(profile) })}</p>
            ) : (
              <ul className="divide-y divide-line">
                {others.slice(0, 6).map((o) => (
                  <li key={o.id}>
                    <Link href={`/my-heart/compare?a=${o.id}&b=${meta.id}`} className="flex items-baseline justify-between gap-3 py-2 text-sm hover:text-heart">
                      <span className="min-w-0 truncate text-ink">{o.title}</span>
                      <span className="shrink-0 text-xs text-ink-3">{when(o)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>

      {ask && (
        <Dialog title={t("keep.reading.deleteTitle")} onClose={() => setAsk(false)}>
          <p className="text-sm text-ink-2">{t("keep.reading.deleteBody", { title: meta.title })}</p>
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            <button type="button" className="btn-secondary" data-autofocus onClick={() => setAsk(false)}>{t("keep.profiles.cancel")}</button>
            <button type="button" className="btn-primary" onClick={async () => {
              router.push(`/my-heart?p=${meta.profileId}`);
              await mutate((s) => s.deleteReading(meta.id));
              forgetQuestions(meta.id);
            }}>{t("keep.reading.delete")}</button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

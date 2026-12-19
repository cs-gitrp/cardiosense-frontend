"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, GitCompare, Trash2 } from "lucide-react";
import { Dialog } from "@/components/keep/Dialog";
import { ProfileChoice } from "@/components/keep/Profiles";
import { EmergencyHelp, SymptomEditor } from "@/components/keep/Symptoms";
import { formatDay, mutate, useKeepQuery, useProfileName } from "@/components/keep/useKeep";
import { Working } from "@/components/system/States";
import { CalmPanel, Limits, Methods, RhythmPanel, Shows, StripTrace, WhyPanel } from "@/components/watch/StripDetails";
import { StatusDot, stripWhen } from "@/components/watch/parts";
import { needsEmergency } from "@/lib/keep/store";
import { useT } from "@/lib/i18n/useT";
import { useLens } from "@/lib/prefs/useLens";
import { calmFor } from "@/lib/watch/calm";
import { stripTime } from "@/lib/watch/strip";

const VENDOR: Record<string, string> = { apple: "Apple Watch", kardia: "Kardia", samsung: "Samsung", withings: "Withings", fitbit: "Fitbit" };

export default function StripView({ id }: { id: string }) {
  const t = useT();
  const lens = useLens();
  const name = useProfileName();
  const router = useRouter();
  const q = useKeepQuery(async (s) => {
    const r = await s.strip(id);
    if (!r) return null;
    return { ...r, profiles: await s.profiles(), siblings: await s.strips(r.meta.profileId), clinic: await s.readings(r.meta.profileId) };
  }, [id]);
  const [ask, setAsk] = useState(false);

  if (q.state === "loading") return <Working label={t("watch.strip.loading")} />;
  if (q.state === "error" || !q.data) {
    return (
      <div className="panel mx-auto max-w-2xl p-8">
        <h1 className="display-m text-ink">{t("watch.strip.notFound")}</h1>
        <p className="mt-2 text-ink-2">{t("watch.strip.notFoundBody")}</p>
        <Link href="/my-heart/watch" className="btn-primary mt-5"><ArrowLeft size={15} aria-hidden /> {t("watch.back")}</Link>
      </div>
    );
  }
  const { meta, strip, profiles, siblings, clinic } = q.data;
  const profile = profiles.find((p) => p.id === meta.profileId);
  const time = stripTime(meta.recorded);
  const w = strip.watch;
  const vendor = VENDOR[strip.vendor] ?? strip.vendor;
  const calm = calmFor(siblings, meta.id);

  return (
    <div className="space-y-6">
      {needsEmergency(meta.note?.tags, meta.note?.text) && <EmergencyHelp />}
      <Link href={`/my-heart/watch?p=${encodeURIComponent(meta.profileId)}`} className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-2 hover:text-heart">
        <ArrowLeft size={15} aria-hidden /> {t("watch.back")}
      </Link>

      <header className="space-y-2">
        <h1 className="display-l break-words text-ink">{time ? t("watch.strip.titleTime", { date: formatDay(meta.day), time }) : t("watch.strip.title", { date: formatDay(meta.day) })}</h1>
        <p className="text-sm text-ink-2">{t("watch.strip.savedFor", { name: name(profile), file: meta.file })}</p>
        <p className="font-mono text-xs text-ink-3">
          {lens !== "me" && w.device
            ? t("watch.strip.deviceFull", { vendor, device: w.device, version: w.software_version ?? "–", lead: strip.lead, seconds: Math.round(strip.seconds) })
            : t("watch.strip.device", { vendor, lead: strip.lead, seconds: Math.round(strip.seconds) })}
        </p>
        <StatusDot m={meta} />
      </header>

      <CalmPanel calm={calm} meta={meta} />
      <WhyPanel strip={strip} />
      <StripTrace strip={strip} />

      <div className="grid gap-5 lg:grid-cols-2">
        <Shows strip={strip} />
        <RhythmPanel strip={strip} />
      </div>
      <Limits meta={meta} strip={strip} />
      {lens === "clinician" && <Methods meta={meta} strip={strip} />}

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="panel min-w-0 p-5" aria-label={t("keep.symptoms.title")}>
          <SymptomEditor key={meta.id} note={meta.note} emergencyAtStart={false} onSave={(tags, text) => mutate((s) => s.setStripNote(meta.id, tags, text))} />
        </section>
        <section className="panel min-w-0 space-y-5 p-5">
          <div className="space-y-1.5">
            <h2 className="font-display text-lg font-semibold text-ink">{t("watch.compare.action")}</h2>
            {clinic.length === 0 ? (
              <p className="text-sm text-ink-2">{t("watch.compare.pickNone", { name: name(profile) })}</p>
            ) : (
              <ul className="divide-y divide-line">
                {clinic.slice(0, 6).map((r) => (
                  <li key={r.id}>
                    <Link href={`/my-heart/watch/compare?s=${encodeURIComponent(meta.id)}&r=${encodeURIComponent(r.id)}`} data-testid="compare-link"
                      className="flex items-baseline justify-between gap-3 py-2 text-sm hover:text-heart">
                      <span className="inline-flex min-w-0 items-center gap-2 text-ink"><GitCompare size={14} className="shrink-0 text-ink-3" aria-hidden /><span className="truncate">{r.title}</span></span>
                      <span className="shrink-0 text-xs text-ink-3">{formatDay(r.recordedAt ?? r.savedAt)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {profiles.length > 1 && (
            <div className="space-y-1.5">
              <p className="font-display text-lg font-semibold text-ink">{t("watch.strip.move")}</p>
              <ProfileChoice profiles={profiles} value={meta.profileId} label={t("watch.strip.move")} onChange={(p) => void mutate((s) => s.moveStrip(meta.id, p))} />
            </div>
          )}
          <button type="button" className="btn-secondary" onClick={() => setAsk(true)}><Trash2 size={15} aria-hidden /> {t("watch.strip.delete")}</button>
        </section>
      </div>

      {ask && (
        <Dialog title={t("watch.strip.deleteTitle")} onClose={() => setAsk(false)}>
          <p className="text-sm text-ink-2">{t("watch.strip.deleteBody", { date: stripWhen(meta) })}</p>
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            <button type="button" className="btn-secondary" data-autofocus onClick={() => setAsk(false)}>{t("keep.profiles.cancel")}</button>
            <button type="button" className="btn-primary" onClick={async () => {
              router.push(`/my-heart/watch?p=${encodeURIComponent(meta.profileId)}`);
              await mutate((s) => s.deleteStrip(meta.id));
            }}>{t("watch.strip.delete")}</button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

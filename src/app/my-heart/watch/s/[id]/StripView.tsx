"use client";
import "@/components/watch/watch.css";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FileDown, Trash2 } from "lucide-react";
import { Dialog } from "@/components/keep/Dialog";
import { ProfileChoice } from "@/components/keep/Profiles";
import { EmergencyHelp, SymptomEditor } from "@/components/keep/Symptoms";
import { formatDay, mutate, useKeepQuery, useProfileName } from "@/components/keep/useKeep";
import { Working } from "@/components/system/States";
import { Now } from "@/components/reading/Now";
import { Today } from "@/components/reading/Today";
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

  if (q.state === "loading") return <Working page label={t("watch.strip.loading")} />;
  if (q.state === "error" || !q.data) {
    return (
      <div className="wt-lost">
        <h1 className="display-l">{t("watch.strip.notFound")}</h1>
        <p className="lede">{t("watch.strip.notFoundBody")}</p>
        <Link href="/my-heart/watch" className="btn-primary">{t("watch.back")}</Link>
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
    <div className="wt wt-strip">
      {needsEmergency(meta.note?.tags, meta.note?.text) && <EmergencyHelp />}
      <header className="wt-open">
        <div>
          <Link href={`/my-heart/watch?p=${encodeURIComponent(meta.profileId)}`} className="wt-back">{t("watch.back")}</Link>
          <h1 className="display-l">{time ? t("watch.strip.titleTime", { date: formatDay(meta.day).replace(/ /g, "\u00a0"), time }) : t("watch.strip.title", { date: formatDay(meta.day).replace(/ /g, "\u00a0") })}</h1>
        </div>
        <div className="wt-from">
          <StatusDot m={meta} />
          <p>{t("watch.strip.savedFor", { name: name(profile), file: meta.file })}</p>
          <p>
            {lens !== "me" && w.device
              ? t("watch.strip.deviceFull", { vendor, device: w.device, version: w.software_version ?? "–", lead: strip.lead, seconds: Math.round(strip.seconds) })
              : t("watch.strip.device", { vendor, lead: strip.lead, seconds: Math.round(strip.seconds) })}
          </p>
        </div>
      </header>

      <Today items={Array.isArray(strip.today) ? strip.today : []} />
      <Now />
      <WhyPanel strip={strip} />
      <StripTrace strip={strip} />
      <CalmPanel calm={calm} meta={meta} />
      <Shows strip={strip} />
      <RhythmPanel strip={strip} />
      <Limits meta={meta} strip={strip} />
      {lens === "clinician" && <Methods meta={meta} strip={strip} />}

      <div className="wt-after">
        <section aria-label={t("keep.symptoms.title")}>
          <SymptomEditor key={meta.id} note={meta.note} emergencyAtStart={false} onSave={(tags, text) => mutate((s) => s.setStripNote(meta.id, tags, text))} />
        </section>
        <section>
          <h2 className="title-sub">{t("watch.compare.action")}</h2>
          {clinic.length === 0 ? <p className="wt-fine">{t("watch.compare.pickNone", { name: name(profile) })}</p> : (
            <ul className="wt-picks">
              {clinic.slice(0, 6).map((r) => (
                <li key={r.id}>
                  <Link href={`/my-heart/watch/compare?s=${encodeURIComponent(meta.id)}&r=${encodeURIComponent(r.id)}`} data-testid="compare-link"><b>{r.title}</b><small>{formatDay(r.recordedAt ?? r.savedAt)}</small></Link>
                </li>
              ))}
            </ul>
          )}
          {profiles.length > 1 && (
            <div className="wt-move">
              <p className="title-item">{t("watch.strip.move")}</p>
              <ProfileChoice profiles={profiles} value={meta.profileId} label={t("watch.strip.move")} onChange={(p) => void mutate((s) => s.moveStrip(meta.id, p))} />
            </div>
          )}
          <Link href={`/my-heart/watch/s/${encodeURIComponent(meta.id)}/print`} className="btn-secondary"><FileDown size={15} aria-hidden /> A page for your doctor</Link>
          <button type="button" className="wt-plain" onClick={() => setAsk(true)}><Trash2 size={15} aria-hidden /> {t("watch.strip.delete")}</button>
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

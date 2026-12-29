"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, FileDown, GitCompare, PencilLine, Trash2 } from "lucide-react";
import { Dialog } from "@/components/keep/Dialog";
import { ProfileChoice } from "@/components/keep/Profiles";
import { EmergencyHelp, SymptomChips, SymptomEditor } from "@/components/keep/Symptoms";
import { useOwnName, useWhen } from "@/components/keep/Timeline";
import { WhenForm } from "@/components/keep/WhenForm";
import { gapText } from "@/components/keep/ago";
import { formatDay, mutate, useKeepQuery, useProfileName } from "@/components/keep/useKeep";
import { ShareReading, useMyShares } from "@/components/share/ShareReading";
import { ReadingView } from "@/components/reading/ReadingView";
import { Working } from "@/components/system/States";
import { dateKey, needsEmergency } from "@/lib/keep/store";
import { stopLinks } from "@/lib/share/share";
import type { ReadingMeta, ReadingSource } from "@/lib/keep/types";
import { forgetQuestions } from "@/lib/guide/questions";
import type { Key } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { photoBytesLabel } from "@/lib/cardiosense/photo";
import "@/components/keep/keep.css";
import "@/components/keep/saved.css";

const FROM: Record<ReadingSource["kind"], Key> = {
  demo: "keep.reading.fromDemo", upload: "keep.reading.fromUpload", photo: "keep.reading.fromPhoto", example: "keep.reading.fromExample", import: "keep.reading.fromImport",
};

/** The readings before and after this one on the person's strip. */
function Along({ me, older, newer }: { me: ReadingMeta; older?: ReadingMeta; newer?: ReadingMeta }) {
  const t = useT();
  const gap = (x: ReadingMeta, k: "before" | "after") => (me.recordedAt && x.recordedAt ? t(`keep.reading.${k}`, { gap: gapText(t, dateKey(me) - dateKey(x)) }) : t(`keep.reading.${k}Plain`));
  const step = (x: ReadingMeta, k: "before" | "after") => (
    <Link href={`/my-heart/r/${encodeURIComponent(x.id)}`} data-step={k} title={x.title}>
      {k === "before" && <ArrowLeft size={16} aria-hidden />}<span>{gap(x, k)}<b>{formatDay(x.recordedAt ?? x.savedAt)}</b></span>{k === "after" && <ArrowRight size={16} aria-hidden />}
    </Link>
  );
  return (
    <div className="sv-along">
      {older ? step(older, "before") : <span>{t("keep.reading.isFirst")}</span>}
      <i aria-hidden />
      {newer ? step(newer, "after") : <span>{t("keep.reading.isLast")}</span>}
    </div>
  );
}

export default function SavedReadingView({ id }: { id: string }) {
  const t = useT();
  const name = useProfileName();
  const own = useOwnName();
  const when = useWhen();
  const router = useRouter();
  const q = useKeepQuery(async (s) => {
    const r = await s.reading(id);
    if (!r) return null;
    return { ...r, profiles: await s.profiles(), strip: await s.readings(r.meta.profileId) };
  }, [id]);
  const [ask, setAsk] = useState<null | "delete" | "note" | "date">(null);
  const close = () => setAsk(null);
  const shared = useMyShares(id).length;

  if (q.state === "loading") return <Working page label={t("keep.reading.loading")} />;
  if (q.state === "error" || !q.data) {
    return (
      <div className="sv-none">
        <h1 className="display-l">{t("keep.reading.notFound")}</h1>
        <p className="lede">{t("keep.reading.notFoundBody")}</p>
        <Link href="/my-heart" className="btn-primary"><ArrowLeft size={15} aria-hidden /> {t("keep.reading.back")}</Link>
      </div>
    );
  }
  const { meta, analysis, profiles, strip, photo } = q.data;
  const profile = profiles.find((p) => p.id === meta.profileId), who = name(profile), self = profile?.self && profile.name === "Me";
  const others = strip.filter((x) => x.id !== meta.id), at = strip.findIndex((x) => x.id === meta.id);
  const home = `/my-heart?p=${encodeURIComponent(meta.profileId)}`;

  return (
    <div className="sv">
      {needsEmergency(meta.note?.tags, meta.note?.text) && <EmergencyHelp />}
      <nav className="sv-top" aria-label={t("keep.title")}>
        <Link href={home} className="kp-back"><ArrowLeft size={16} aria-hidden /> {t("keep.reading.back")}</Link>
        {others.length > 0 && <Along me={meta} older={strip[at + 1]} newer={strip[at - 1]} />}
      </nav>

      <ReadingView
        analysis={analysis}
        title={own(meta)}
        guide={{ savedId: meta.id }}
        photoSrc={photo && !photo.type.includes("pdf") ? photo.dataUrl : null}
        badge={
          <div className="sv-where">
            <p><b>{self ? t("keep.reading.onYours") : t("keep.reading.on", { name: who })}</b>, {meta.recordedAt ? formatDay(meta.recordedAt) : when(meta).replace(/^./, (c) => c.toLowerCase())}</p>
            <p>{meta.recordedAt && `${t("keep.reading.savedDay", { date: formatDay(meta.savedAt) })} `}{t(FROM[meta.source.kind] ?? "keep.reading.fromImport")}. {t("keep.reading.here")}.</p>
            <SymptomChips note={meta.note} />
            <button type="button" className="kp-plain" onClick={() => setAsk("note")}><PencilLine size={15} aria-hidden /> {t(meta.note ? "keep.reading.editNote" : "keep.reading.addNote")}</button>
          </div>
        }
        actions={
          <>
            <Link href={`/my-heart/r/${meta.id}/print`} className="btn-primary"><FileDown size={15} aria-hidden /> {t("keep.reading.pdf")}</Link>
            <ShareReading meta={meta} analysis={analysis} />
            {others.length > 0 && (
              <Link href={`/my-heart/compare?a=${others[0].id}&b=${meta.id}`} className="btn-secondary"><GitCompare size={15} aria-hidden /> {t("keep.reading.compare")}</Link>
            )}
            <button type="button" className="btn-secondary" onClick={() => setAsk("delete")}><Trash2 size={15} aria-hidden /> {t("keep.reading.delete")}</button>
          </>
        }
      />

      <section className="sv-kept" aria-labelledby="sv-kept-h">
        <h2 id="sv-kept-h" className="display-m">{t("keep.reading.about")}</h2>
        <dl>
          <div>
            <dt>{t("keep.reading.recordedLabel")}</dt>
            <dd className="sv-big">{meta.recordedAt ? formatDay(meta.recordedAt) : t("keep.strip.noDate")}</dd>
            <dd>{t("keep.reading.recordedHint")}</dd>
            <dd><button type="button" className="kp-plain" onClick={() => setAsk("date")}><PencilLine size={15} aria-hidden /> {t(meta.recordedAt ? "keep.strip.changeDate" : "keep.strip.askDate")}</button></dd>
          </div>
          {profiles.length > 1 && (
            <div>
              <dt>{t("keep.reading.move")}</dt>
              <dd><ProfileChoice profiles={profiles} value={meta.profileId} label={t("keep.reading.move")} onChange={(p) => void mutate((s) => s.moveReading(meta.id, p))} /></dd>
            </div>
          )}
          {meta.photoBytes != null && photo && (
            <div>
              <dt>{t("photo.keep.kept")}</dt>
              <dd>{photo.name}, {photoBytesLabel(meta.photoBytes)}. {t("photo.keep.notInExport")}</dd>
              <dd><button type="button" className="kp-plain" onClick={() => void mutate((s) => s.forgetPhoto(meta.id))}>{t("photo.keep.remove")}</button></dd>
            </div>
          )}
          <div data-wide>
            <dt>{t("keep.reading.compareWith")}</dt>
            {others.length === 0 ? <dd>{t("keep.reading.compareNone", { name: who })}</dd> : (
              <dd>
                <ul>
                  {others.slice(0, 6).map((o) => (
                    <li key={o.id}><Link href={`/my-heart/compare?a=${o.id}&b=${meta.id}`}><b>{own(o)}</b><span>{when(o)}</span></Link></li>
                  ))}
                </ul>
              </dd>
            )}
          </div>
        </dl>
      </section>

      {ask === "note" && (
        <Dialog title={t("keep.reading.noteTitle")} onClose={close} className="kp-dialog-wide">
          <SymptomEditor heading={false} note={meta.note} onSave={(tags, text) => mutate((s) => s.setNote(meta.id, tags, text))} />
          <div className="kp-dialog-acts"><button type="button" className="btn-primary" onClick={close}>{t("keep.save.close")}</button></div>
        </Dialog>
      )}
      {ask === "date" && (
        <Dialog title={t("keep.strip.dateTitle")} onClose={close}>
          <WhenForm value={meta.recordedAt} onCancel={close} onSave={async (d) => { await mutate((s) => s.setRecordedAt(meta.id, d)); close(); }} />
        </Dialog>
      )}
      {ask === "delete" && (
        <Dialog title={t("keep.reading.deleteTitle")} onClose={close}>
          <p>{t("keep.reading.deleteBody", { title: meta.title })}</p>
          {shared > 0 && <p>The {shared === 1 ? "link" : `${shared} links`} you&rsquo;ve shared to it will stop working too.</p>}
          <div className="kp-dialog-acts">
            <button type="button" className="btn-secondary" data-autofocus onClick={close}>{t("keep.profiles.cancel")}</button>
            <button type="button" className="btn-primary" onClick={async () => {
              router.push(home);
              await stopLinks(meta.id); // any that can't be reached now stay listed in My heart, to stop later
              await mutate((s) => s.deleteReading(meta.id));
              forgetQuestions(meta.id);
            }}>{t("keep.reading.delete")}</button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

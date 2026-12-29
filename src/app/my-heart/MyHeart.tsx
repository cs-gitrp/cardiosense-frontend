"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, GitCompare, Pencil, Plus, Trash2 } from "lucide-react";
import { DataPanel, useBackup } from "@/components/keep/DataPanel";
import { Dialog } from "@/components/keep/Dialog";
import { EmptyStrip } from "@/components/keep/EmptyStrip";
import { LifeStrip } from "@/components/keep/LifeStrip";
import { NameForm, ProfileChoice } from "@/components/keep/Profiles";
import { Toast } from "@/components/keep/Toast";
import { formatDay, mutate, useKeepQuery, useProfileName } from "@/components/keep/useKeep";
import { ExperimentDoor, PrintoutsDoor, SyncDoor, WatchDoor } from "@/components/keep/WatchDoor";
import { WhenForm } from "@/components/keep/WhenForm";
import { useReducedMotion } from "@/components/see/hooks";
import { Working } from "@/components/system/States";
import { useLanding } from "@/components/system/useLanding";
import type { Profile, ReadingMeta, SavedReading } from "@/lib/keep/types";
import { useT } from "@/lib/i18n/useT";
import "@/components/keep/keep.css";

type Ask = null | "add" | "rename" | "delete";
type Note = { message: string; undo?: SavedReading } | null;

export default function MyHeart() {
  useLanding();
  const t = useT();
  const name = useProfileName();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const q = useKeepQuery(async (s) => ({ profiles: await s.profiles(), readings: await s.readings(), strips: await s.strips(), experiments: await s.experiments() }), []);
  const [ask, setAsk] = useState<Ask>(null);
  const [note, setNote] = useState<Note>(null);
  const [selecting, setSelecting] = useState(false);
  const [chosen, setChosen] = useState<string[]>([]);
  const [dating, setDating] = useState<ReadingMeta | null>(null);
  const clearNote = useCallback(() => setNote(null), []);
  const backup = useBackup((message) => setNote({ message }));
  const reduced = useReducedMotion(), [leaving, setLeaving] = useState(false), wait = useRef(0);
  useEffect(() => () => clearTimeout(wait.current), []);

  if (q.state === "loading") return <Working page label={t("keep.loading")} />;
  if (q.state === "error") return <p role="alert" className="kp-failed display-m">{t("keep.failed")}</p>;

  const { profiles, readings, strips, experiments } = q.data;
  const counts: Record<string, number> = {};
  for (const r of readings) counts[r.profileId] = (counts[r.profileId] ?? 0) + 1;
  for (const s of strips) counts[s.profileId] = (counts[s.profileId] ?? 0) + 1;
  const wanted = params.get("p");
  const current: Profile = profiles.find((p) => p.id === wanted) ?? profiles.find((p) => counts[p.id]) ?? profiles[0];
  const mine = readings.filter((r) => r.profileId === current.id);
  const myStrips = strips.filter((s) => s.profileId === current.id);
  const asked = experiments.filter((e) => e.profileId === current.id);
  const nobody = readings.length === 0 && strips.length === 0;

  const self = current.self && current.name === "Me", who = name(current);
  const show = (id: string) => router.replace(`${pathname}?p=${encodeURIComponent(id)}`, { scroll: false });
  const stopChoosing = () => { setSelecting(false); setChosen([]); };
  // one person's strip is pulled off the desk before the next is laid down
  const choose = (id: string) => {
    if (id === current.id) return;
    stopChoosing();
    clearTimeout(wait.current);
    if (reduced) return show(id);
    setLeaving(true);
    wait.current = window.setTimeout(() => { setLeaving(false); show(id); }, 240);
  };
  const remove = async (id: string) => {
    const gone = await mutate((s) => s.deleteReading(id));
    setNote({ message: t("keep.timeline.deleted", { title: gone.meta.title }), undo: gone });
  };
  const toggle = (id: string) => setChosen((c) => (c.includes(id) ? c.filter((x) => x !== id) : c.length >= 2 ? [c[1], id] : [...c, id]));

  const blank = mine.length === 0 && myStrips.length === 0;
  return (
    <div className="kp">
      <header className="kp-head">
        <h1 className="display-xl">{t("keep.title")}</h1>
        <div>
          <p className="lede">{t("keep.intro")}</p>
          {!q.persistent && <p className="kp-warn">{t("keep.memoryOnly")}</p>}
        </div>
      </header>

      <div className="kp-desk">
        <div className="kp-bar">
          <div className="kp-people">
            {(profiles.length > 1 || !nobody) && <ProfileChoice large profiles={profiles} value={current.id} onChange={choose} label={t("keep.profiles.label")} counts={counts} />}
            <button type="button" className="kp-plain" onClick={() => setAsk("add")}><Plus size={16} aria-hidden /> {t("keep.profiles.add")}</button>
          </div>
        </div>
        {!nobody && (
            <div className="kp-tools">
              <h2 className="sr-only">{self ? t("keep.timeline.headingSelf") : t("keep.timeline.heading", { name: who })}</h2>
              <p>{[
                mine.length > 0 && (mine.length > 1 && mine[mine.length - 1].recordedAt ? t("keep.strip.from", { n: mine.length, date: formatDay(mine[mine.length - 1].recordedAt) }) : t("keep.timeline.count", { n: mine.length })),
                myStrips.length > 0 && (myStrips.length === 1 ? t("watch.home.dayOne") : t("watch.home.count", { n: myStrips.length })),
              ].filter(Boolean).join(". ")}</p>
              <button type="button" className="kp-plain" onClick={() => setAsk("rename")}><Pencil size={14} aria-hidden /> {t("keep.profiles.rename")}</button>
              <button type="button" className="kp-plain" onClick={() => setAsk("delete")}><Trash2 size={14} aria-hidden /> {t("keep.profiles.delete")}</button>
              {mine.length >= 2 && !selecting && (
                <button type="button" className="btn-secondary" onClick={() => setSelecting(true)}><GitCompare size={15} aria-hidden /> {t("keep.timeline.compareStart")}</button>
              )}
            </div>
        )}

        <div key={current.id} className="kp-lay" data-leaving={leaving || undefined}>
          {blank ? (
            <EmptyStrip kick={nobody ? t("keep.empty.title") : t("keep.empty.person", { name: who })}
              title={self ? t("keep.empty.waiting") : t("keep.empty.waitingPerson", { name: who })}
              body={nobody || self ? t("keep.empty.body") : t("keep.empty.personBody", { name: who })}
              watchHref={`/my-heart/watch/import?p=${encodeURIComponent(current.id)}`} onBackup={backup.open}>
              {backup.problem}
            </EmptyStrip>
          ) : (
            <LifeStrip name={who} readings={mine} strips={myStrips} selecting={selecting} chosen={chosen} onToggle={toggle}
              onDelete={(id) => void remove(id)} onDate={setDating} />
          )}
        </div>
        {backup.input}
      </div>

      <div className="kp-parts">
        <WatchDoor profileId={current.id} count={myStrips.length} />
        <ExperimentDoor profileId={current.id} running={asked.filter((e) => !e.openedAt).length} done={asked.filter((e) => e.openedAt).length} />
        <PrintoutsDoor profileId={current.id} />
        <SyncDoor />
        <DataPanel onMessage={(m) => setNote({ message: m })} />
      </div>

      {selecting && (
        <div className="kp-choose" role="group" aria-label={t("keep.timeline.compareHint")}>
          <span aria-live="polite">{chosen.length ? t("keep.timeline.compareChosen", { n: chosen.length }) : t("keep.timeline.compareHint")}</span>
          <button type="button" className="btn-ghost" onClick={stopChoosing}>{t("keep.timeline.compareCancel")}</button>
          {chosen.length === 2 ? (
            <Link href={`/my-heart/compare?a=${chosen[0]}&b=${chosen[1]}`} className="btn-primary">{t("keep.timeline.compareGo")} <ArrowRight size={15} aria-hidden /></Link>
          ) : (
            <button type="button" className="btn-primary" disabled>{t("keep.timeline.compareGo")}</button>
          )}
        </div>
      )}

      {dating && (
        <Dialog title={t("keep.strip.dateTitle")} onClose={() => setDating(null)}>
          <WhenForm value={dating.recordedAt} onCancel={() => setDating(null)}
            onSave={async (d) => { await mutate((s) => s.setRecordedAt(dating.id, d)); setDating(null); }} />
        </Dialog>
      )}
      {ask === "add" && (
        <Dialog title={t("keep.profiles.addTitle")} onClose={() => setAsk(null)}>
          <NameForm submitLabel={t("keep.profiles.addConfirm")} onCancel={() => setAsk(null)}
            onSubmit={async (n) => { const p = await mutate((s) => s.addProfile(n)); setAsk(null); choose(p.id); }} />
        </Dialog>
      )}
      {ask === "rename" && (
        <Dialog title={t("keep.profiles.renameTitle", { name: name(current) })} onClose={() => setAsk(null)}>
          <NameForm initial={name(current)} submitLabel={t("keep.profiles.renameConfirm")} onCancel={() => setAsk(null)}
            onSubmit={async (n) => { await mutate((s) => s.renameProfile(current.id, n)); setAsk(null); }} />
        </Dialog>
      )}
      {ask === "delete" && (
        <Dialog title={t("keep.profiles.deleteTitle", { name: name(current) })} onClose={() => setAsk(null)}>
          <p>
            {mine.length ? t("keep.profiles.deleteBody", { name: name(current), n: mine.length }) : t("keep.profiles.deleteBodyNone", { name: name(current) })}
          </p>
          <div className="kp-dialog-acts">
            <button type="button" className="btn-secondary" data-autofocus onClick={() => setAsk(null)}>{t("keep.profiles.cancel")}</button>
            <button type="button" className="btn-primary" onClick={async () => {
              const who = name(current);
              await mutate((s) => s.deleteProfile(current.id));
              setAsk(null);
              router.replace(pathname, { scroll: false });
              setNote({ message: t("keep.profiles.deleted", { name: who }) });
            }}>{t("keep.profiles.deleteConfirm", { name: name(current) })}</button>
          </div>
        </Dialog>
      )}

      {note && (
        <Toast key={note.message + (note.undo?.meta.id ?? "")} message={note.message} onDone={clearNote}
          action={note.undo ? t("keep.timeline.undo") : undefined}
          onAction={note.undo ? async () => { const u = note.undo!; setNote(null); await mutate((s) => s.restore(u)); } : undefined} />
      )}
    </div>
  );
}

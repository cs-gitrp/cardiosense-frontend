"use client";
import { useCallback, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, GitCompare, HeartPulse, Pencil, Plus, Trash2 } from "lucide-react";
import { Dialog } from "@/components/keep/Dialog";
import { DataPanel } from "@/components/keep/DataPanel";
import { NameForm, ProfileChoice } from "@/components/keep/Profiles";
import { ReadingCard } from "@/components/keep/Timeline";
import { StripDayCard, WatchCard } from "@/components/watch/HeartEntries";
import { mixedTimeline } from "@/lib/watch/timeline";
import { Toast } from "@/components/keep/Toast";
import { mutate, useKeepQuery, useProfileName } from "@/components/keep/useKeep";
import { Working } from "@/components/system/States";
import type { Profile, SavedReading } from "@/lib/keep/types";
import { useT } from "@/lib/i18n/useT";

type Ask = null | "add" | "rename" | "delete";
type Note = { message: string; undo?: SavedReading } | null;

export default function MyHeart() {
  const t = useT();
  const name = useProfileName();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const q = useKeepQuery(async (s) => ({ profiles: await s.profiles(), readings: await s.readings(), strips: await s.strips() }), []);
  const [ask, setAsk] = useState<Ask>(null);
  const [note, setNote] = useState<Note>(null);
  const [selecting, setSelecting] = useState(false);
  const [chosen, setChosen] = useState<string[]>([]);
  const clearNote = useCallback(() => setNote(null), []);

  if (q.state === "loading") return <Working label={t("keep.loading")} />;
  if (q.state === "error") return <p role="alert" className="panel p-5 text-ink-2">{t("keep.failed")}</p>;

  const { profiles, readings, strips } = q.data;
  const counts: Record<string, number> = {};
  for (const r of readings) counts[r.profileId] = (counts[r.profileId] ?? 0) + 1;
  for (const s of strips) counts[s.profileId] = (counts[s.profileId] ?? 0) + 1;
  const wanted = params.get("p");
  const current: Profile = profiles.find((p) => p.id === wanted) ?? profiles.find((p) => counts[p.id]) ?? profiles[0];
  const mine = readings.filter((r) => r.profileId === current.id);
  const myStrips = strips.filter((s) => s.profileId === current.id);
  const entries = mixedTimeline(mine, myStrips);
  const nobody = readings.length === 0 && strips.length === 0;

  const choose = (id: string) => {
    setSelecting(false);
    setChosen([]);
    router.replace(`${pathname}?p=${id}`, { scroll: false });
  };
  const remove = async (id: string) => {
    const gone = await mutate((s) => s.deleteReading(id));
    setNote({ message: t("keep.timeline.deleted", { title: gone.meta.title }), undo: gone });
  };
  const toggle = (id: string) => setChosen((c) => (c.includes(id) ? c.filter((x) => x !== id) : c.length >= 2 ? [c[1], id] : [...c, id]));

  return (
    <div className="space-y-8">
      <header className="max-w-3xl">
        <h1 className="display-l text-ink">{t("keep.title")}</h1>
        <p className="mt-3 text-ink-2">{t("keep.intro")}</p>
        {!q.persistent && <p className="mt-3 rounded-[10px] border border-[color:var(--call-unsure-line)] bg-unsure-soft px-4 py-3 text-sm text-ink-2">{t("keep.memoryOnly")}</p>}
      </header>

      {nobody ? (
        <section className="panel mx-auto max-w-2xl p-8 text-center" aria-labelledby="keep-empty">
          <HeartPulse size={28} className="mx-auto text-heart" aria-hidden />
          <h2 id="keep-empty" className="mt-3 font-display text-xl font-semibold text-ink">{t("keep.empty.title")}</h2>
          <p className="mx-auto mt-2 max-w-lg text-ink-2">{t("keep.empty.body")}</p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Link href="/read" className="btn-primary">{t("keep.empty.cta")} <ArrowRight size={15} aria-hidden /></Link>
            <Link href={`/my-heart/watch/import?p=${encodeURIComponent(current.id)}`} className="btn-secondary">{t("watch.home.add")}</Link>
            <button type="button" className="btn-secondary" onClick={() => setAsk("add")}><Plus size={15} aria-hidden /> {t("keep.profiles.add")}</button>
          </div>
          {profiles.length > 1 && (
            <div className="mt-6 flex justify-center">
              <ProfileChoice profiles={profiles} value={current.id} onChange={choose} label={t("keep.profiles.label")} />
            </div>
          )}
        </section>
      ) : (
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <section aria-labelledby="keep-tl" className="min-w-0 space-y-4">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <ProfileChoice profiles={profiles} value={current.id} onChange={choose} label={t("keep.profiles.label")} counts={counts} />
                <button type="button" className="btn-ghost !px-3 !py-1.5" onClick={() => setAsk("add")}><Plus size={15} aria-hidden /> {t("keep.profiles.add")}</button>
              </div>
              <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line pb-3">
                <div className="min-w-0">
                  <h2 id="keep-tl" className="display-m break-words text-ink">
                    {current.self && current.name === "Me" ? t("keep.timeline.headingSelf") : t("keep.timeline.heading", { name: current.name })}
                  </h2>
                  <p className="text-sm text-ink-3">{t("keep.timeline.count", { n: mine.length })}{myStrips.length ? ` · ${t("watch.home.count", { n: myStrips.length })}` : ""}</p>
                </div>
                <div className="flex flex-wrap gap-1">
                  <button type="button" className="btn-ghost !px-3 !py-1.5" onClick={() => setAsk("rename")}><Pencil size={14} aria-hidden /> {t("keep.profiles.rename")}</button>
                  <button type="button" className="btn-ghost !px-3 !py-1.5" onClick={() => setAsk("delete")}><Trash2 size={14} aria-hidden /> {t("keep.profiles.delete")}</button>
                </div>
              </div>
            </div>

            {mine.length === 0 && myStrips.length === 0 ? (
              <div className="panel p-6">
                <p className="font-display font-semibold text-ink">{t("keep.empty.person", { name: name(current) })}</p>
                <p className="mt-1 text-sm text-ink-2">{t("keep.empty.personBody", { name: name(current) })}</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Link href="/read" className="btn-primary">{t("keep.empty.cta")} <ArrowRight size={15} aria-hidden /></Link>
                  <Link href={`/my-heart/watch/import?p=${encodeURIComponent(current.id)}`} className="btn-secondary">{t("watch.home.add")}</Link>
                </div>
              </div>
            ) : (
              <>
                {mine.length >= 2 && (
                  <div className="flex flex-wrap items-center gap-2">
                    {selecting ? (
                      <>
                        <span className="text-sm text-ink-2" aria-live="polite">{chosen.length ? t("keep.timeline.compareChosen", { n: chosen.length }) : t("keep.timeline.compareHint")}</span>
                        {chosen.length === 2 ? (
                          <Link href={`/my-heart/compare?a=${chosen[0]}&b=${chosen[1]}`} className="btn-primary">{t("keep.timeline.compareGo")} <ArrowRight size={15} aria-hidden /></Link>
                        ) : (
                          <button type="button" className="btn-primary" disabled>{t("keep.timeline.compareGo")}</button>
                        )}
                        <button type="button" className="btn-ghost" onClick={() => { setSelecting(false); setChosen([]); }}>{t("keep.timeline.compareCancel")}</button>
                      </>
                    ) : (
                      <button type="button" className="btn-secondary" onClick={() => setSelecting(true)}><GitCompare size={15} aria-hidden /> {t("keep.timeline.compareStart")}</button>
                    )}
                  </div>
                )}
                <ol className="space-y-3">
                  {entries.map((e) => e.kind === "reading" ? (
                    <ReadingCard key={e.reading.id} r={e.reading} selecting={selecting} selected={chosen.includes(e.reading.id)} onSelect={() => toggle(e.reading.id)} onDelete={() => void remove(e.reading.id)} />
                  ) : (
                    <StripDayCard key={`w-${e.day}`} day={e.day} strips={e.strips} profileId={current.id} />
                  ))}
                </ol>
              </>
            )}
          </section>
          <aside className="space-y-4">
            <WatchCard profileId={current.id} count={myStrips.length} />
            <DataPanel onMessage={(m) => setNote({ message: m })} />
          </aside>
        </div>
      )}

      {nobody && <div className="mx-auto max-w-2xl"><DataPanel onMessage={(m) => setNote({ message: m })} /></div>}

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
          <p className="text-sm text-ink-2">
            {mine.length ? t("keep.profiles.deleteBody", { name: name(current), n: mine.length }) : t("keep.profiles.deleteBodyNone", { name: name(current) })}
          </p>
          <div className="mt-4 flex flex-wrap justify-end gap-2">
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

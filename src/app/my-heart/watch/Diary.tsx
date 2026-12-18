"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, FileHeart, Leaf, Plus, Upload } from "lucide-react";
import { Dialog } from "@/components/keep/Dialog";
import { NameForm, ProfileChoice } from "@/components/keep/Profiles";
import { formatDay, mutate, useKeepQuery, useProfileName } from "@/components/keep/useKeep";
import { Working } from "@/components/system/States";
import { StripRow, stripWhen } from "@/components/watch/parts";
import { useT } from "@/lib/i18n/useT";
import { latestCalm } from "@/lib/watch/calm";
import { NO_FILTERS, buildDays, calendar, type Filters } from "@/lib/watch/timeline";
import { Calendar } from "@/components/watch/Calendar";
import type { Profile } from "@/lib/keep/types";
import { cn } from "@/lib/utils";

export default function Diary() {
  const t = useT();
  const name = useProfileName();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const q = useKeepQuery(async (s) => ({ profiles: await s.profiles(), strips: await s.strips(), readings: await s.readings() }), []);
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [day, setDay] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const data = q.state === "ready" ? q.data : null;
  const counts: Record<string, number> = {};
  for (const s of data?.strips ?? []) counts[s.profileId] = (counts[s.profileId] ?? 0) + 1;
  const wanted = params.get("p");
  const current: Profile | undefined = data ? data.profiles.find((p) => p.id === wanted) ?? data.profiles.find((p) => counts[p.id]) ?? data.profiles[0] : undefined;
  const mine = useMemo(() => (data && current ? data.strips.filter((s) => s.profileId === current.id) : []), [data, current]);
  const clinic = useMemo(() => (data && current ? data.readings.filter((r) => r.profileId === current.id) : []), [data, current]);
  const days = useMemo(() => buildDays(mine, clinic, filters, day), [mine, clinic, filters, day]);
  const months = useMemo(() => calendar(mine, clinic), [mine, clinic]);
  const calm = useMemo(() => latestCalm(mine), [mine]);

  if (q.state === "loading") return <Working label={t("watch.loading")} />;
  if (q.state === "error" || !data || !current) return <p role="alert" className="panel p-5 text-ink-2">{t("watch.failed")}</p>;

  const who = name(current);
  const self = current.self && current.name === "Me";
  const choose = (id: string) => { setDay(null); router.replace(`${pathname}?p=${id}`, { scroll: false }); };
  const toggle = (k: keyof Filters) => setFilters((f) => ({ ...f, [k]: !f[k] }));
  const importHref = `/my-heart/watch/import?p=${encodeURIComponent(current.id)}`;

  return (
    <div className="space-y-6">
      <Link href={`/my-heart?p=${current.id}`} className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-2 hover:text-heart">
        <ArrowLeft size={15} aria-hidden /> {t("watch.backHeart")}
      </Link>
      <header className="max-w-3xl space-y-3">
        <h1 className="display-l text-ink">{t("watch.title")}</h1>
        <p className="text-ink-2">{t("watch.diary.intro")}</p>
        {!q.persistent && <p className="rounded-[10px] border border-[color:var(--call-unsure-line)] bg-unsure-soft px-4 py-3 text-sm text-ink-2">{t("keep.memoryOnly")}</p>}
      </header>

      <div className="flex flex-wrap items-center gap-2">
        <ProfileChoice profiles={data.profiles} value={current.id} onChange={choose} label={t("keep.profiles.label")} counts={counts} />
        <button type="button" className="btn-ghost !px-3 !py-1.5" onClick={() => setAdding(true)}><Plus size={15} aria-hidden /> {t("keep.profiles.add")}</button>
      </div>

      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line pb-3">
        <div className="min-w-0">
          <h2 className="display-m break-words text-ink">{self ? t("watch.diary.headingSelf") : t("watch.diary.heading", { name: who })}</h2>
          <p className="text-sm text-ink-3">{t("watch.diary.count", { n: mine.length, r: clinic.length })}</p>
        </div>
        <Link href={importHref} className="btn-primary"><Upload size={15} aria-hidden /> {t("watch.diary.add")}</Link>
      </div>

      {mine.length === 0 ? (
        <section className="panel max-w-2xl p-6">
          <p className="font-display font-semibold text-ink">{t("watch.diary.empty", { name: who })}</p>
          <p className="mt-1 text-sm text-ink-2">{t("watch.diary.emptyBody")}</p>
          <Link href={importHref} className="btn-primary mt-4"><Upload size={15} aria-hidden /> {t("watch.diary.add")}</Link>
        </section>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <section aria-label={t("watch.title")} className="min-w-0 space-y-4">
            {calm && (
              <div data-testid="calm-banner" className="flex items-start gap-3 rounded-[14px] border border-line bg-surface-2 px-4 py-3">
                <Leaf size={18} className="mt-0.5 shrink-0 text-ok" aria-hidden />
                <div className="min-w-0 text-sm">
                  <p className="font-medium text-ink">{self ? t("watch.calm.bannerSelf") : t("watch.calm.banner", { name: who })}</p>
                  <p className="mt-0.5 text-ink-2">{calm.advice === "stop" ? t("watch.calm.stop", { n: calm.position, m: calm.minutes }) : t("watch.calm.onceMore")}</p>
                  <Link href={`/my-heart/watch/s/${encodeURIComponent(calm.latest.id)}`} className="mt-1 inline-block text-ink underline underline-offset-4 hover:text-heart">{stripWhen(calm.latest)}</Link>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t("watch.diary.filters")}>
              <span className="label-mono mr-1">{t("watch.diary.filters")}</span>
              <button type="button" aria-pressed={!filters.inconclusive && !filters.symptoms} onClick={() => setFilters(NO_FILTERS)} className={chip(!filters.inconclusive && !filters.symptoms)}>{t("watch.diary.all")}</button>
              <button type="button" aria-pressed={filters.inconclusive} onClick={() => toggle("inconclusive")} className={chip(filters.inconclusive)}>{t("watch.diary.inconclusive")}</button>
              <button type="button" aria-pressed={filters.symptoms} onClick={() => toggle("symptoms")} className={chip(filters.symptoms)}>{t("watch.diary.symptoms")}</button>
            </div>
            <p className="text-xs text-ink-3">{t("watch.diary.baselineNote")}</p>
            {day && (
              <p className="flex flex-wrap items-center gap-2 text-sm text-ink-2">
                {t("watch.diary.showing", { date: formatDay(day) })}
                <button type="button" className="btn-ghost !px-2 !py-1" onClick={() => setDay(null)}>{t("watch.diary.showAll")}</button>
              </p>
            )}

            {days.every((d) => !d.strips.length) && <p className="panel p-4 text-sm text-ink-2">{t("watch.diary.noneMatch")}</p>}
            <ol className="space-y-5">
              {days.map((d) => (
                <li key={d.day} data-testid="diary-day" data-day={d.day}>
                  <h3 className="label-mono mb-2">{formatDay(d.day)}</h3>
                  <ul className="space-y-2">
                    {d.readings.map((r) => (
                      <li key={r.id}>
                        <Link href={`/my-heart/r/${r.id}`} data-testid="clinic-row"
                          className="flex items-start gap-3 rounded-[12px] border border-dashed border-line-strong bg-surface-2 px-4 py-3 hover:border-ink-3">
                          <FileHeart size={18} className="mt-0.5 shrink-0 text-heart" aria-hidden />
                          <span className="min-w-0 flex-1">
                            <span className="block break-words font-medium text-ink">{r.title}</span>
                            <span className="text-sm text-ink-2">{t("watch.diary.clinic")} · {t("watch.diary.baseline")}{r.summary.hr != null ? ` · ${Math.round(r.summary.hr)} bpm` : ""}</span>
                          </span>
                        </Link>
                      </li>
                    ))}
                    {d.strips.map((s) => <li key={s.id}><StripRow m={s} /></li>)}
                  </ul>
                </li>
              ))}
            </ol>
          </section>
          <aside className="space-y-4">
            <Calendar months={months} selected={day} onSelect={setDay} />
          </aside>
        </div>
      )}

      {adding && (
        <Dialog title={t("keep.profiles.addTitle")} onClose={() => setAdding(false)}>
          <NameForm submitLabel={t("keep.profiles.addConfirm")} onCancel={() => setAdding(false)}
            onSubmit={async (n) => { const p = await mutate((s) => s.addProfile(n)); setAdding(false); choose(p.id); }} />
        </Dialog>
      )}
    </div>
  );
}

const chip = (on: boolean) => cn("rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors",
  on ? "border-[color:var(--heart-line)] bg-heart-soft text-ink" : "border-line bg-surface text-ink-2 hover:text-ink");

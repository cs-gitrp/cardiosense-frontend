"use client";
import "@/components/watch/watch.css";
import { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Plus, Upload } from "lucide-react";
import { Dialog } from "@/components/keep/Dialog";
import { NameForm, ProfileChoice } from "@/components/keep/Profiles";
import { formatDay, mutate, useKeepQuery, useProfileName } from "@/components/keep/useKeep";
import { Working } from "@/components/system/States";
import { DayLine, EmptyDay } from "@/components/watch/DayLine";
import { StripRow, stripWhen } from "@/components/watch/parts";
import { useT } from "@/lib/i18n/useT";
import { latestCalm } from "@/lib/watch/calm";
import { NO_FILTERS, buildDays, calendar, type Filters } from "@/lib/watch/timeline";
import { Calendar } from "@/components/watch/Calendar";
import { Trends } from "@/components/watch/Trends";
import { afibCall } from "@/lib/watch/strip";
import type { StripMeta } from "@/lib/watch/types";
import type { KeepStore } from "@/lib/keep/store";
import type { Profile } from "@/lib/keep/types";

/** Strips saved before the diary compared the two readers don't carry CardioSense's answer: read it from the recording. */
const withAfib = (s: KeepStore, metas: StripMeta[]) => Promise.all(metas.map(async (m) => {
  if (m.rhythm.afib !== undefined) return m;
  const full = await s.strip(m.id);
  return { ...m, rhythm: { ...m.rhythm, afib: full ? afibCall(full.strip) : null } };
}));

export default function Diary() {
  const t = useT();
  const name = useProfileName();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const q = useKeepQuery(async (s) => ({ profiles: await s.profiles(), strips: await withAfib(s, await s.strips()), readings: await s.readings() }), []);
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

  if (q.state === "loading") return <Working page label={t("watch.loading")} />;
  if (q.state === "error" || !data || !current) return <p role="alert" className="display-m">{t("watch.failed")}</p>;

  const who = name(current);
  const self = current.self && current.name === "Me";
  const choose = (id: string) => { setDay(null); router.replace(`${pathname}?p=${id}`, { scroll: false }); };
  const toggle = (k: keyof Filters) => setFilters((f) => ({ ...f, [k]: !f[k] }));
  const importHref = `/my-heart/watch/import?p=${encodeURIComponent(current.id)}`;

  return (
    <div className="wt">
      <header className="wt-open">
        <div>
          <Link href={`/my-heart?p=${current.id}`} className="wt-back">{t("watch.backHeart")}</Link>
          <h1 className="display-l">{self ? t("watch.diary.headingSelf") : t("watch.diary.heading", { name: who })}</h1>
        </div>
        <div>
          <p className="lede">{t("watch.diary.intro")}</p>
          <p className="wt-count">{t("watch.diary.count", { n: mine.length, r: clinic.length })}</p>
        </div>
      </header>
      {!q.persistent && <p className="cal">{t("keep.memoryOnly")}</p>}

      <div className="wt-bar">
        <div>
          <ProfileChoice profiles={data.profiles} value={current.id} onChange={choose} label={t("keep.profiles.label")} counts={counts} />
          <button type="button" className="wt-plain" onClick={() => setAdding(true)}><Plus size={15} aria-hidden /> {t("keep.profiles.add")}</button>
        </div>
        {mine.length > 0 && <Link href={importHref} className="btn-primary"><Upload size={15} aria-hidden /> {t("watch.diary.add")}</Link>}
      </div>

      {mine.length === 0 ? (
        <EmptyDay title={self ? "No watch ECGs yet" : t("watch.diary.empty", { name: who })} body={t("watch.diary.emptyBody")}>
          <Link href={importHref} className="btn-primary"><Upload size={15} aria-hidden /> {t("watch.diary.add")}</Link>
        </EmptyDay>
      ) : (
        <>
        <Trends key={current.id} strips={mine} />
        <div className="wt-book">
          <section aria-label={t("watch.title")} className="min-w-0">
            {calm && (
              <div data-testid="calm-banner" className="cal wt-calm">
                <p className="title-item">{self ? t("watch.calm.bannerSelf") : t("watch.calm.banner", { name: who })}</p>
                <p>{calm.advice === "stop" ? t("watch.calm.stop", { n: calm.position, m: calm.minutes }) : t("watch.calm.onceMore")}</p>
                <Link href={`/my-heart/watch/s/${encodeURIComponent(calm.latest.id)}`} className="pen-link">{stripWhen(calm.latest)}</Link>
              </div>
            )}

            <div className="wt-filter" role="group" aria-label={t("watch.diary.filters")}>
              <button type="button" aria-pressed={!filters.inconclusive && !filters.symptoms} onClick={() => setFilters(NO_FILTERS)}>{t("watch.diary.all")}</button>
              <button type="button" aria-pressed={filters.inconclusive} onClick={() => toggle("inconclusive")}>{t("watch.diary.inconclusive")}</button>
              <button type="button" aria-pressed={filters.symptoms} onClick={() => toggle("symptoms")}>{t("watch.diary.symptoms")}</button>
            </div>
            <p className="wt-fine">{t("watch.diary.baselineNote")}</p>
            {day && (
              <p className="wt-only">
                {t("watch.diary.showing", { date: formatDay(day) })} <button type="button" className="pen-link" onClick={() => setDay(null)}>{t("watch.diary.showAll")}</button>
              </p>
            )}

            {days.every((d) => !d.strips.length) && <p className="wt-none">{t("watch.diary.noneMatch")}</p>}
            <ol>
              {days.map((d) => (
                <li key={d.day} data-testid="diary-day" data-day={d.day} className="wt-day">
                  <h2 className="title-sub">{formatDay(d.day)}</h2>
                  {d.strips.length > 0 && <DayLine strips={d.strips} />}
                  <ul>
                    {d.readings.map((r) => (
                      <li key={r.id}>
                        <Link href={`/my-heart/r/${r.id}`} data-testid="clinic-row" className="wt-row" data-clinic="">
                          <span className="wt-time">12-lead</span>
                          <span><b>{r.title}</b><small>{t("watch.diary.clinic")} · {t("watch.diary.baseline")}{r.summary.hr != null ? ` · ${Math.round(r.summary.hr)} bpm` : ""}</small></span>
                        </Link>
                      </li>
                    ))}
                    {d.strips.map((x) => <li key={x.id}><StripRow m={x} /></li>)}
                  </ul>
                </li>
              ))}
            </ol>
          </section>
          <aside><Calendar months={months} selected={day} onSelect={setDay} /></aside>
        </div>
        </>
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

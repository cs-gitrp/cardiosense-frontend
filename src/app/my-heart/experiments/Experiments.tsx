"use client";
import { useMemo } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Ask } from "@/components/experiment/Ask";
import { Checked } from "@/components/experiment/Checked";
import { Played } from "@/components/experiment/Played";
import { questionOf, whoseOf } from "@/components/experiment/words";
import { ProfileChoice } from "@/components/keep/Profiles";
import { formatDay, mutate, useKeepQuery, useProfileName } from "@/components/keep/useKeep";
import { Working } from "@/components/system/States";
import { answerOf, cardsFor, tableOf, wordsOf } from "@/lib/keep/experiment";
import type { Experiment, ReadingMeta } from "@/lib/keep/types";
import type { StripMeta } from "@/lib/watch/types";
import { useT } from "@/lib/i18n/useT";
import "@/components/experiment/experiment.css";

/** One experiment in the list: its question, a small picture of its table, and where it stands. */
function Row({ e, readings, strips, whose }: { e: Experiment; readings: ReadingMeta[]; strips: StripMeta[]; whose: { my: string; Your: string } }) {
  const t = useMemo(() => tableOf(e, cardsFor(e, readings, strips)), [e, readings, strips]);
  const a = e.openedAt ? answerOf(e, t) : null, open = !!a;
  const state = a ? wordsOf(e, a, whose.Your).head
    : e.openedAt ? "Some of its readings are no longer in My heart."
      : t.ready ? "All in, and ready to turn over."
        : e.design === "pairs" ? `${t.have[0]} of ${e.each} days.` : `${t.have[0]} of ${e.each}, and ${t.have[1]} of ${e.each}.`;
  const news = !e.openedAt && !t.ready ? t.fresh.length : 0;
  return (
    <li>
      <Link href={`/my-heart/experiments/${encodeURIComponent(e.id)}`} className="xp-line" data-open={open || undefined}>
        <span className="xp-mini" aria-hidden>
          {[0, 1].map((s) => <span key={s} data-side={s}>{Array.from({ length: e.each }, (_, i) => <i key={i} data-in={i < t.have[s] || undefined} />)}</span>)}
        </span>
        <span className="xp-q"><b className="title-item">{questionOf(e, whose.my)}</b><small>Asked {formatDay(e.createdAt)}</small></span>
        <span className="xp-state">{state}{news > 0 && <b> {news === 1 ? "1 new reading" : `${news} new readings`} to sort.</b>}</span>
      </Link>
    </li>
  );
}

export default function Experiments() {
  const t = useT(), name = useProfileName(), router = useRouter(), pathname = usePathname(), params = useSearchParams();
  const q = useKeepQuery(async (s) => ({ profiles: await s.profiles(), all: await s.experiments(), readings: await s.readings(), strips: await s.strips() }), []);
  if (q.state === "loading") return <Working page label="Opening your experiments" />;
  if (q.state === "error") return <p role="alert" className="kp-failed display-m">{t("keep.failed")}</p>;
  const { profiles, all, readings, strips } = q.data;
  const again = all.find((e) => e.id === params.get("again")) ?? null;
  const who = profiles.find((p) => p.id === (again?.profileId ?? params.get("p"))) ?? profiles[0];
  const mine = all.filter((e) => e.profileId === who.id), whose = whoseOf(who, name(who));
  const counts = Object.fromEntries(profiles.map((p) => [p.id, all.filter((e) => e.profileId === p.id).length]));
  const ask = (
    <Ask key={`${who.id} ${again?.id ?? ""}`} whose={whose.my} start={again} onStart={async (a) => {
      const e = await mutate((s) => s.startExperiment({ ...a, profileId: who.id }));
      router.push(`/my-heart/experiments/${encodeURIComponent(e.id)}`);
    }} />
  );
  const list = mine.length > 0 && (
    <section className="xp-list" aria-labelledby="xp-list-h">
      <h2 id="xp-list-h" className="display-m">On the table</h2>
      <ul>{mine.map((e) => <Row key={e.id} e={e} readings={readings} strips={strips} whose={whose} />)}</ul>
    </section>
  );
  return (
    <div className="xp">
      <Link href={`/my-heart?p=${encodeURIComponent(who.id)}`} className="xp-backto">Back to My heart</Link>
      <header className="xp-head">
        <h1 className="display-xl">Ask your own heart.</h1>
        <div>
          <p className="lede">Does coffee speed it up? Does a walk settle it? Record a few each way, sort them blind, and turn them over together. You get the difference, and how sure it is.</p>
          {!q.persistent && <p className="kp-warn">{t("keep.memoryOnly")}</p>}
        </div>
      </header>
      {profiles.length > 1 && <div className="xp-who"><ProfileChoice large profiles={profiles} value={who.id} counts={counts} label="Whose heart" onChange={(id) => router.replace(`${pathname}?p=${encodeURIComponent(id)}`, { scroll: false })} /></div>}
      {again ? <>{ask}{list}</> : <>{list}{ask}</>}
      <Played />
      <Checked />
      <p className="xp-112">Feeling unwell is never part of an experiment. For chest pain, fainting or trouble breathing, stop and call <a href="tel:112">112</a>.</p>
    </div>
  );
}

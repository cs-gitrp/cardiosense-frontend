"use client";
import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, Info } from "lucide-react";
import { CompareView } from "@/components/keep/CompareView";
import { LifeStrip } from "@/components/keep/LifeStrip";
import { ProfileChoice } from "@/components/keep/Profiles";
import { useKeepQuery, useProfileName } from "@/components/keep/useKeep";
import { Working } from "@/components/system/States";
import { byNewest } from "@/lib/keep/store";
import { useT } from "@/lib/i18n/useT";
import "@/components/keep/keep.css";
import "@/components/keep/compare.css";

/** Choose two readings of one person, on their own strip, when the address doesn't name them. */
function Picker({ note }: { note?: string }) {
  const t = useT(), name = useProfileName();
  const q = useKeepQuery(async (s) => ({ profiles: await s.profiles(), readings: await s.readings() }), []);
  const [who, setWho] = useState<string | null>(null);
  const [chosen, setChosen] = useState<string[]>([]);
  if (q.state === "loading") return <Working page label={t("keep.loading")} />;
  if (q.state === "error") return <p role="alert" className="kp-failed display-m">{t("keep.failed")}</p>;
  const counts: Record<string, number> = {};
  for (const r of q.data.readings) counts[r.profileId] = (counts[r.profileId] ?? 0) + 1;
  const able = q.data.profiles.filter((p) => (counts[p.id] ?? 0) >= 2);
  const current = able.find((p) => p.id === who) ?? able[0];
  return (
    <div className="kp cm-picker">
      <header>
        <h1 className="display-l">{t("keep.compare.title")}</h1>
        {note && <p role="alert" className="kp-warn">{note}</p>}
        <p className="lede">{t(current ? "keep.compare.pick" : "keep.compare.pickNone")}</p>
        {!current && <Link href="/read" className="btn-primary">{t("keep.empty.cta")} <ArrowRight size={15} aria-hidden /></Link>}
      </header>
      {current && (
        <>
          <div className="kp-bar">
            <ProfileChoice large profiles={able} value={current.id} counts={counts} onChange={(id) => { setWho(id); setChosen([]); }} label={t("keep.profiles.label")} />
          </div>
          <div key={current.id} className="kp-lay">
            <LifeStrip name={name(current)} readings={q.data.readings.filter((r) => r.profileId === current.id)} selecting chosen={chosen}
              onToggle={(id) => setChosen((c) => (c.includes(id) ? c.filter((x) => x !== id) : c.length >= 2 ? [c[1], id] : [...c, id]))} />
          </div>
          <div className="kp-choose" role="group" aria-label={t("keep.timeline.compareHint")}>
            <span aria-live="polite">{chosen.length ? t("keep.timeline.compareChosen", { n: chosen.length }) : t("keep.timeline.compareHint")}</span>
            {chosen.length === 2 ? (
              <Link href={`/my-heart/compare?a=${chosen[0]}&b=${chosen[1]}`} className="btn-primary">{t("keep.timeline.compareGo")} <ArrowRight size={15} aria-hidden /></Link>
            ) : <button type="button" className="btn-primary" disabled>{t("keep.timeline.compareGo")}</button>}
          </div>
        </>
      )}
    </div>
  );
}

export default function ComparePage() {
  const t = useT();
  const params = useSearchParams();
  const a = params.get("a"), b = params.get("b"), want = `${a}|${b}`;
  const q = useKeepQuery(async (s) => ({ want, list: a && b ? [await s.reading(a), await s.reading(b)] : [] }), [want]);
  // what was opened for the last address is not an answer about this one
  const opening = q.state === "loading" || (q.state === "ready" && q.data.want !== want);
  const list = q.state === "ready" ? q.data.list : [];
  const pair = !opening && list[0] && list[1] ? [list[0], list[1]].sort((p, r) => byNewest(r.meta, p.meta)) : null;

  let body: React.ReactNode;
  if (!a || !b) body = <Picker />;
  else if (a === b) body = <Picker note={t("keep.compare.sameReading")} />;
  else if (opening) body = <Working label={t("keep.reading.loading")} />;
  else if (!pair) body = <Picker note={t("keep.compare.missingReading")} />;
  else {
    body = (
      <CompareView key={want} earlier={pair[0]} later={pair[1]}
        note={pair[0].meta.profileId !== pair[1].meta.profileId ? <p><Info size={17} aria-hidden />{t("keep.compare.otherPeople")}</p> : undefined} />
    );
  }
  return (
    <>
      <Link href={pair ? `/my-heart?p=${encodeURIComponent(pair[1].meta.profileId)}` : "/my-heart"} className="kp-back"><ArrowLeft size={16} aria-hidden /> {t("keep.reading.back")}</Link>
      {body}
    </>
  );
}

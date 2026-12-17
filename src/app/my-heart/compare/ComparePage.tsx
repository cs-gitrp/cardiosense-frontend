"use client";
import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { CompareView } from "@/components/keep/CompareView";
import { ProfileChoice } from "@/components/keep/Profiles";
import { useWhen } from "@/components/keep/Timeline";
import { useKeepQuery } from "@/components/keep/useKeep";
import { Working } from "@/components/system/States";
import { byNewest } from "@/lib/keep/store";
import { useT } from "@/lib/i18n/useT";
import { cn } from "@/lib/utils";

/** Choose two readings of one person when the address doesn't name them. */
function Picker({ note }: { note?: string }) {
  const t = useT();
  const when = useWhen();
  const q = useKeepQuery(async (s) => ({ profiles: await s.profiles(), readings: await s.readings() }), []);
  const [who, setWho] = useState<string | null>(null);
  const [chosen, setChosen] = useState<string[]>([]);
  if (q.state !== "ready") return <Working label={t("keep.loading")} />;
  const counts: Record<string, number> = {};
  for (const r of q.data.readings) counts[r.profileId] = (counts[r.profileId] ?? 0) + 1;
  const able = q.data.profiles.filter((p) => (counts[p.id] ?? 0) >= 2);
  const current = able.find((p) => p.id === who) ?? able[0];
  return (
    <div className="space-y-4">
      {note && <p role="alert" className="rounded-[10px] border border-[color:var(--call-unsure-line)] bg-unsure-soft px-4 py-3 text-sm text-ink-2">{note}</p>}
      {!current ? (
        <div className="panel p-6">
          <p className="text-ink-2">{t("keep.compare.pickNone")}</p>
          <Link href="/read" className="btn-primary mt-4">{t("keep.empty.cta")} <ArrowRight size={15} aria-hidden /></Link>
        </div>
      ) : (
        <>
          <p className="text-ink-2">{t("keep.compare.pick")}</p>
          {able.length > 1 && <ProfileChoice profiles={able} value={current.id} onChange={(id) => { setWho(id); setChosen([]); }} label={t("keep.profiles.label")} />}
          <ul className="space-y-2">
            {q.data.readings.filter((r) => r.profileId === current.id).map((r) => {
              const on = chosen.includes(r.id);
              return (
                <li key={r.id}>
                  <button type="button" aria-pressed={on} onClick={() => setChosen((c) => (on ? c.filter((x) => x !== r.id) : c.length >= 2 ? [c[1], r.id] : [...c, r.id]))}
                    className={cn("panel flex w-full items-baseline justify-between gap-3 p-3 text-left", on && "border-[color:var(--heart-line)] bg-heart-soft")}>
                    <span className="min-w-0 break-words text-ink">{r.title}</span>
                    <span className="shrink-0 text-xs text-ink-3">{when(r)} · {on ? t("keep.compare.chosen") : t("keep.compare.choose")}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          {chosen.length === 2 ? (
            <Link href={`/my-heart/compare?a=${chosen[0]}&b=${chosen[1]}`} className="btn-primary">{t("keep.timeline.compareGo")} <ArrowRight size={15} aria-hidden /></Link>
          ) : <button type="button" className="btn-primary" disabled>{t("keep.timeline.compareGo")}</button>}
        </>
      )}
    </div>
  );
}

export default function ComparePage() {
  const t = useT();
  const params = useSearchParams();
  const a = params.get("a"), b = params.get("b");
  const q = useKeepQuery(async (s) => (a && b ? [await s.reading(a), await s.reading(b)] : null), [a, b]);

  let body: React.ReactNode;
  if (!a || !b) body = <Picker />;
  else if (a === b) body = <Picker note={t("keep.compare.sameReading")} />;
  else if (q.state === "loading") body = <Working label={t("keep.reading.loading")} />;
  else if (q.state === "error" || !q.data || !q.data[0] || !q.data[1]) body = <Picker note={t("keep.compare.missingReading")} />;
  else {
    const [x, y] = [q.data[0], q.data[1]].sort((p, r) => byNewest(r.meta, p.meta));
    body = (
      <>
        {x.meta.profileId !== y.meta.profileId && <p className="mb-4 text-sm text-ink-2">{t("keep.compare.otherPeople")}</p>}
        <CompareView earlier={x} later={y} />
      </>
    );
  }
  return (
    <div className="space-y-6">
      <header>
        <Link href="/my-heart" className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-2 hover:text-heart">
          <ArrowLeft size={15} aria-hidden /> {t("keep.reading.back")}
        </Link>
        <h1 className="display-l mt-2 text-ink">{t("keep.compare.title")}</h1>
      </header>
      {body}
    </div>
  );
}

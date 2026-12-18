"use client";
import Link from "next/link";
import { ArrowRight, Watch } from "lucide-react";
import { formatDay } from "@/components/keep/useKeep";
import { useT } from "@/lib/i18n/useT";
import { needsReason } from "@/lib/watch/strip";
import type { StripMeta } from "@/lib/watch/types";
import { StripRow } from "./parts";

/** On the My heart timeline: one day of watch strips as one entry, the first few listed. */
export function StripDayCard({ day, strips, profileId }: { day: string; strips: StripMeta[]; profileId: string }) {
  const t = useT();
  const inc = strips.filter((s) => needsReason(s.labelKind)).length;
  return (
    <li className="panel space-y-2 p-4" data-testid="strip-day">
      <p className="flex flex-wrap items-center gap-x-3 text-xs text-ink-3">
        <span className="inline-flex items-center gap-1.5"><Watch size={14} aria-hidden /> {formatDay(day)}</span>
        <span>{strips.length === 1 ? t("watch.home.dayOne") : t("watch.home.day", { n: strips.length })}{inc ? ` · ${t("watch.home.inconclusive", { n: inc })}` : ""}</span>
      </p>
      <ul className="space-y-1.5">{strips.slice(0, 3).map((s) => <li key={s.id}><StripRow m={s} compact /></li>)}</ul>
      {strips.length > 3 && (
        <Link href={`/my-heart/watch?p=${encodeURIComponent(profileId)}`} className="inline-flex items-center gap-1 text-sm text-ink-2 hover:text-heart">{t("watch.home.open")} <ArrowRight size={14} aria-hidden /></Link>
      )}
    </li>
  );
}

/** The watch diary's door on My heart. */
export function WatchCard({ profileId, count }: { profileId: string; count: number }) {
  const t = useT();
  return (
    <section className="panel space-y-2 p-5" aria-labelledby="wd-card">
      <h2 id="wd-card" className="flex items-center gap-2 font-display text-lg font-semibold text-ink"><Watch size={18} className="text-heart" aria-hidden /> {t("watch.home.title")}</h2>
      <p className="text-sm text-ink-2">{t("watch.home.body")}</p>
      {count > 0 && <p className="text-sm text-ink-3">{t("watch.home.count", { n: count })}</p>}
      <div className="flex flex-wrap gap-2 pt-1">
        <Link href={`/my-heart/watch?p=${encodeURIComponent(profileId)}`} className="btn-secondary">{t("watch.home.open")}</Link>
        <Link href={`/my-heart/watch/import?p=${encodeURIComponent(profileId)}`} className="btn-ghost">{t("watch.home.add")}</Link>
      </div>
    </section>
  );
}

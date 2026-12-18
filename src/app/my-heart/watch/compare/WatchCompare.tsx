"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, GitCompare } from "lucide-react";
import { formatDay, useKeepQuery, useProfileName } from "@/components/keep/useKeep";
import { Working } from "@/components/system/States";
import { ClinicCompareView } from "@/components/watch/ClinicCompareView";
import { useT } from "@/lib/i18n/useT";

export default function WatchCompare() {
  const t = useT();
  const name = useProfileName();
  const params = useSearchParams();
  const sid = params.get("s") ?? "";
  const rid = params.get("r");
  const q = useKeepQuery(async (s) => {
    const st = await s.strip(sid);
    if (!st) return null;
    const profile = (await s.profiles()).find((p) => p.id === st.meta.profileId) ?? null;
    return { st, profile, clinic: await s.readings(st.meta.profileId), reading: rid ? await s.reading(rid) : null };
  }, [sid, rid]);

  if (q.state === "loading") return <Working label={t("watch.loading")} />;
  const back = sid ? `/my-heart/watch/s/${encodeURIComponent(sid)}` : "/my-heart/watch";
  return (
    <div className="space-y-6">
      <Link href={back} className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-2 hover:text-heart">
        <ArrowLeft size={15} aria-hidden /> {t("watch.back")}
      </Link>
      <header className="max-w-3xl space-y-2">
        <h1 className="display-l text-ink">{t("watch.compare.title")}</h1>
        <p className="text-ink-2">{t("watch.compare.intro")}</p>
      </header>
      {q.state === "error" || !q.data ? (
        <p role="alert" className="panel p-5 text-ink-2">{t("watch.compare.missing")}</p>
      ) : q.data.reading ? (
        <ClinicCompareView meta={q.data.st.meta} strip={q.data.st.strip} reading={q.data.reading.meta} analysis={q.data.reading.analysis} />
      ) : rid ? (
        <p role="alert" className="panel p-5 text-ink-2">{t("watch.compare.missing")}</p>
      ) : q.data.clinic.length === 0 ? (
        <p className="panel p-5 text-ink-2">{t("watch.compare.pickNone", { name: name(q.data.profile) })}</p>
      ) : (
        <section className="panel space-y-2 p-5">
          <h2 className="font-display text-lg font-semibold text-ink">{t("watch.compare.pick")}</h2>
          <ul className="divide-y divide-line">
            {q.data.clinic.map((r) => (
              <li key={r.id}>
                <Link href={`/my-heart/watch/compare?s=${encodeURIComponent(sid)}&r=${encodeURIComponent(r.id)}`} className="flex items-baseline justify-between gap-3 py-2 text-sm hover:text-heart">
                  <span className="inline-flex min-w-0 items-center gap-2 text-ink"><GitCompare size={14} className="shrink-0 text-ink-3" aria-hidden /><span className="truncate">{r.title}</span></span>
                  <span className="shrink-0 text-xs text-ink-3">{formatDay(r.recordedAt ?? r.savedAt)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

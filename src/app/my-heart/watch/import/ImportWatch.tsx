"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { useKeepQuery } from "@/components/keep/useKeep";
import { Working } from "@/components/system/States";
import { ImportPanel } from "@/components/watch/ImportPanel";
import { useT } from "@/lib/i18n/useT";
import { clearPendingWatchFiles, peekPendingWatchFiles } from "@/lib/watch/pending";

export default function ImportWatch() {
  const t = useT();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  // files handed over from /read, taken once on the first render
  const [initial] = useState<File[] | null>(() => peekPendingWatchFiles());
  useEffect(() => clearPendingWatchFiles(), []);
  const q = useKeepQuery((s) => s.profiles(), []);
  if (q.state === "loading") return <Working label={t("watch.loading")} />;
  if (q.state === "error") return <p role="alert" className="panel p-5 text-ink-2">{t("watch.failed")}</p>;
  const wanted = params.get("p");
  const current = q.data.find((p) => p.id === wanted) ?? q.data[0];

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link href={`/my-heart/watch?p=${encodeURIComponent(current.id)}`} className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-2 hover:text-heart">
        <ArrowLeft size={15} aria-hidden /> {t("watch.back")}
      </Link>
      <header className="space-y-3">
        <h1 className="display-l text-ink">{t("watch.import.title")}</h1>
        {!q.persistent && <p className="rounded-[10px] border border-[color:var(--call-unsure-line)] bg-unsure-soft px-4 py-3 text-sm text-ink-2">{t("keep.memoryOnly")}</p>}
      </header>
      <ImportPanel profiles={q.data} profileId={current.id} initialFiles={initial} fromRead={!!initial?.length}
        onProfile={(id) => router.replace(`${pathname}?p=${encodeURIComponent(id)}`, { scroll: false })} />
    </div>
  );
}

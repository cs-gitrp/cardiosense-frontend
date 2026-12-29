"use client";
import "@/components/watch/watch.css";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useKeepQuery } from "@/components/keep/useKeep";
import { PhotoBatch } from "@/components/keep/PhotoBatch";
import { Working } from "@/components/system/States";
import { clearPendingPhotoFiles, peekPendingPhotoFiles } from "@/lib/keep/pendingPhotos";
import { useT } from "@/lib/i18n/useT";

export default function ImportPhotos() {
  const t = useT();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  // pictures handed over from /read, taken once on the first render
  const [initial] = useState<File[] | null>(() => peekPendingPhotoFiles());
  useEffect(() => clearPendingPhotoFiles(), []);
  const q = useKeepQuery((s) => s.profiles(), []);
  if (q.state === "loading") return <Working page label="Opening My heart" />;
  if (q.state === "error") return <p role="alert" className="cal">My heart could not be opened on this device.</p>;
  const wanted = params.get("p");
  const current = q.data.find((p) => p.id === wanted) ?? q.data[0];
  return (
    <div className="wt">
      <Link href={`/my-heart?p=${encodeURIComponent(current.id)}`} className="wt-back">Back to My heart</Link>
      <header className="space-y-3">
        <h1 className="display-l text-ink">Add old printouts</h1>
        <p className="lede">Photos or scans of paper ECGs from over the years, read one after another and laid on the timeline by the date each was recorded.</p>
        {!q.persistent && <p className="rounded-sm border border-[color:var(--call-unsure-line)] bg-unsure-soft px-4 py-3 text-sm text-ink-2">{t("keep.memoryOnly")}</p>}
      </header>
      <PhotoBatch profiles={q.data} profileId={current.id} initialFiles={initial}
        onProfile={(id) => router.replace(`${pathname}?p=${encodeURIComponent(id)}`, { scroll: false })} />
    </div>
  );
}

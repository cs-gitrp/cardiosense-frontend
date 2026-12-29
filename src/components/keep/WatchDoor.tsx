"use client";
/** The watch diary's place on My heart: the thread that runs beside the strip. */
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { loadSession } from "@/lib/sync/auth";
import { useT } from "@/lib/i18n/useT";

export function WatchDoor({ profileId, count }: { profileId: string; count: number }) {
  const t = useT(), p = encodeURIComponent(profileId);
  return (
    <section className="kp-part" aria-labelledby="wd-card">
      <h2 id="wd-card" className="display-m">{t("watch.home.title")}</h2>
      <p className="kp-part-say">{t("keep.strip.thread")}{count > 0 && ` ${t("watch.home.count", { n: count })}.`}</p>
      <div className="kp-part-acts">
        <Link href={`/my-heart/watch?p=${p}`} className="btn-secondary">{t("watch.home.open")} <ArrowRight size={15} aria-hidden /></Link>
        <Link href={`/my-heart/watch/import?p=${p}`} className="btn-ghost">{t("watch.home.add")}</Link>
      </div>
    </section>
  );
}

/** Heart experiments: a question to one's own heart, answered from these readings. */
export function ExperimentDoor({ profileId, running, done }: { profileId: string; running: number; done: number }) {
  const say = [running > 0 && (running === 1 ? "one on the table" : `${running} on the table`), done > 0 && (done === 1 ? "one answered" : `${done} answered`)].filter(Boolean).join(", ");
  return (
    <section className="kp-part" aria-labelledby="xd-card">
      <h2 id="xd-card" className="display-m">Ask it a question</h2>
      <p className="kp-part-say">Does coffee speed it up? Does a walk settle it? Record a few each way, and see the difference and how sure it is.{say && ` ${say[0].toUpperCase()}${say.slice(1)}.`}</p>
      <div className="kp-part-acts">
        <Link href={`/my-heart/experiments?p=${encodeURIComponent(profileId)}`} className="btn-secondary">{say ? "Open your experiments" : "Try an experiment"} <ArrowRight size={15} aria-hidden /></Link>
      </div>
    </section>
  );
}

/** Old printouts, many at once: the door to /my-heart/photos for this person. */
export function PrintoutsDoor({ profileId }: { profileId: string }) {
  const p = encodeURIComponent(profileId);
  return (
    <section className="kp-part" aria-labelledby="pd-card">
      <h2 id="pd-card" className="display-m">Old printouts</h2>
      <p className="kp-part-say">Photos or scans of paper ECGs from over the years, read one after another and laid on the timeline by the date each was recorded.</p>
      <div className="kp-part-acts">
        <Link href={`/my-heart/photos?p=${p}`} className="btn-secondary">Add old printouts <ArrowRight size={15} aria-hidden /></Link>
      </div>
    </section>
  );
}

/** Keeping the same heart on several devices: the door to /my-heart/sync, saying where this browser stands. */
export function SyncDoor() {
  const [on, setOn] = useState<null | { since: string | null }>(null);
  useEffect(() => {
    const s = loadSession();
    if (!s) return;
    let since: string | null = null;
    try { since = localStorage.getItem(`cs-sync-last:${s.account}`); } catch { /* nothing */ }
    setOn({ since });
  }, []);
  return (
    <section className="kp-part" aria-labelledby="sy-card">
      <h2 id="sy-card" className="display-m">On your other devices</h2>
      <p className="kp-part-say">
        {on ? (on.since ? `Kept in sync, last on ${new Date(on.since).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}.` : "Signed in for sync on this browser.")
          : "Your phone and laptop can show the same timeline. Each reading leaves this browser sealed with a key only you hold; we can\u2019t open it."}
      </p>
      <div className="kp-part-acts">
        <Link href="/my-heart/sync" className="btn-secondary">{on ? "Sync now" : "Keep in sync"} <ArrowRight size={15} aria-hidden /></Link>
      </div>
    </section>
  );
}

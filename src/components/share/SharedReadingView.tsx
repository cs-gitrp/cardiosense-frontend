"use client";
/** What opens from a share link or its QR code. The key is read from the part after "#", never sent. */
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { EmergencyHelp, SymptomChips } from "@/components/keep/Symptoms";
import { formatDay } from "@/components/keep/useKeep";
import { ReadingView } from "@/components/reading/ReadingView";
import { ErrorState, Working } from "@/components/system/States";
import { needsEmergency } from "@/lib/keep/store";
import { OpenError, openShare, type OpenProblem, type SharedReading } from "@/lib/share/share";

const SAY: Record<OpenProblem, { title: string; body: string }> = {
  incomplete: { title: "This link is missing its last part", body: "The part after the # is the key that opens the reading. Some apps cut it off. Ask for the link again, or scan the QR code instead." },
  gone: { title: "This link no longer works", body: "It ran out of time, or the person who made it stopped it. Ask them for a new one." },
  unreadable: { title: "This reading can't be opened", body: "The key in the link doesn't fit this reading, so the link was probably changed on the way. Ask for it again." },
};

type State = { k: "opening" } | { k: "open"; r: SharedReading & { expiresAt: string } } | { k: "no"; why: OpenProblem } | { k: "error"; e: unknown };

export function SharedReadingView({ id }: { id: string }) {
  const [s, setS] = useState<State>({ k: "opening" });
  const open = useCallback(() => {
    const c = new AbortController();
    setS({ k: "opening" });
    openShare(id, window.location.hash.slice(1), { signal: c.signal })
      .then((r) => setS({ k: "open", r }))
      .catch((e) => { if (!c.signal.aborted) setS(e instanceof OpenError ? { k: "no", why: e.problem } : { k: "error", e }); });
    return () => c.abort();
  }, [id]);
  useEffect(() => {
    let stop = open();
    const again = () => { stop(); stop = open(); }; // a corrected link pasted over this one changes only the hash
    window.addEventListener("hashchange", again);
    return () => { window.removeEventListener("hashchange", again); stop(); };
  }, [open]);

  if (s.k === "opening") return <Working label="Opening the shared reading" />;
  if (s.k === "error") return <ErrorState error={s.e} onRetry={open} />;
  if (s.k === "no") {
    return (
      <section className="max-w-2xl space-y-4" data-testid="share-problem">
        <h1 className="display-l text-ink">{SAY[s.why].title}</h1>
        <p className="lede">{SAY[s.why].body}</p>
        <Link href="/" className="btn-secondary">What is CardioSense?</Link>
      </section>
    );
  }
  const { analysis, note, recordedAt, sharedAt, expiresAt } = s.r;
  return (
    <div className="space-y-6" data-testid="shared-reading">
      {needsEmergency(note?.tags, note?.text) && <EmergencyHelp />}
      <ReadingView
        analysis={analysis}
        title="A shared ECG reading"
        badge={
          <div className="space-y-1.5 text-sm text-ink-2">
            <p>{recordedAt ? <>Recorded <b className="text-ink">{formatDay(recordedAt)}</b>. </> : "No recording date was given. "}Shared {formatDay(sharedAt.slice(0, 10))}, opens until {formatDay(expiresAt.slice(0, 10))}.</p>
            <p>Shared by whoever sent you this link. CardioSense doesn&apos;t know who they are or whose ECG this is.</p>
            <SymptomChips note={note} />
          </div>
        }
        actions={<Link href="/read" className="btn-secondary">Read an ECG of your own</Link>}
      />
    </div>
  );
}

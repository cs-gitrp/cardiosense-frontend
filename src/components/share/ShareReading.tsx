"use client";
/** Share one saved reading with a doctor or a relative: a link and its QR code, encrypted, expiring, stoppable.
 * <ShareReading meta analysis/> is the button with its dialog; the words are English only and live here. */
import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { Check, Copy, Link2Off, QrCode as QrIcon, Send } from "lucide-react";
import { Dialog } from "@/components/keep/Dialog";
import { formatDay } from "@/components/keep/useKeep";
import { ApiError } from "@/lib/cardiosense/client";
import type { Analysis } from "@/lib/cardiosense/types";
import type { ReadingMeta } from "@/lib/keep/types";
import { DAYS, makeShare, myShares, onSharesChange, shareUrl, sharingStatus, stopShare, type MyShare, type ShareFor } from "@/lib/share/share";
import { QrCode } from "./QrCode";

export function shareProblem(e: unknown, doing: "make" | "stop"): string {
  if (e instanceof ApiError) {
    if (e.kind === "offline") return "This device is offline. Try again when it's back.";
    if (e.kind === "rate_limited") return "That was a lot of links in a short time. Wait a minute, then try again.";
    if (e.kind === "too_large") return "This reading is too large for a link. The PDF still works.";
    if (e.message.startsWith("This browser would not remember")) return e.message;
  }
  return doing === "make" ? "The link couldn't be made. Nothing was shared. Try again in a minute." : "The link couldn't be stopped, so it still works. Try again in a minute.";
}

const signature = (readingId?: string) => JSON.stringify(myShares(readingId));

/** The links this browser made that still work, kept current. */
export function useMyShares(readingId?: string): MyShare[] {
  const s = useSyncExternalStore(onSharesChange, () => signature(readingId), () => "[]");
  return JSON.parse(s) as MyShare[];
}

export function ShareReading({ meta, analysis, className = "btn-secondary" }: { meta: ReadingMeta; analysis: Analysis; className?: string }) {
  const [open, setOpen] = useState(false);
  const live = useMyShares(meta.id);
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}>
        <Send size={15} aria-hidden /> {live.length ? `Shared (${live.length} ${live.length === 1 ? "link" : "links"})` : "Share"}
      </button>
      {open && (
        <Dialog title="Share this reading" onClose={() => setOpen(false)} className="kp-dialog-wide">
          <ShareBody meta={meta} analysis={analysis} />
        </Dialog>
      )}
    </>
  );
}

export const stillOpen = (n: number) => `${n === 1 ? "1 shared link" : `${n} shared links`} couldn't be stopped and still ${n === 1 ? "works" : "work"}. Stop ${n === 1 ? "it" : "them"} under "Links you've shared" when you're online.`;

/** Every link this browser made that still works, for My heart's data panel. Renders nothing when there are none. */
export function SharedLinks() {
  const live = useMyShares();
  if (!live.length) return null;
  return (
    <section aria-labelledby="shared-links-h" className="kp-part">
      <h2 id="shared-links-h" className="display-m">Links you&apos;ve shared</h2>
      <p className="kp-part-say">Anyone with one of these can open that reading until its last day, or until you stop it here.</p>
      <ul className="mt-6 space-y-6">{live.map((s) => <Link key={s.id} s={s} fresh={false} />)}</ul>
    </section>
  );
}

function ShareBody({ meta, analysis }: { meta: ReadingMeta; analysis: Analysis }) {
  const id = useId();
  const live = useMyShares(meta.id);
  const [on, setOn] = useState<"asking" | "on" | "off" | "unknown">("asking");
  const [who, setWho] = useState<ShareFor>("doctor");
  const [days, setDays] = useState<number>(30);
  const [withNote, setWithNote] = useState(true);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [fresh, setFresh] = useState<string | null>(null);
  useEffect(() => {
    const c = new AbortController();
    sharingStatus({ signal: c.signal }).then((s) => setOn(s.available ? "on" : "off")).catch(() => { if (!c.signal.aborted) setOn("unknown"); });
    return () => c.abort();
  }, []);

  const make = async () => {
    setBusy(true);
    setProblem(null);
    try {
      const s = await makeShare({ analysis, recordedAt: meta.recordedAt, note: withNote ? meta.note : null }, { days, for: who, readingId: meta.id });
      setFresh(s.id);
    } catch (e) {
      setProblem(shareProblem(e, "make"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6" data-testid="share">
      {live.length > 0 && (
        <ul className="space-y-6" aria-label="Links that work now">
          {live.map((s) => <Link key={s.id} s={s} fresh={s.id === fresh} />)}
        </ul>
      )}
      {on === "off" ? (
        <p role="status" className="text-ink-2">Sharing isn&apos;t set up on this server yet. The PDF for your doctor works without it.</p>
      ) : (
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void make(); }}>
          {live.length > 0 && <h3 className="font-medium text-ink">Make another link</h3>}
          <fieldset>
            <legend className="mb-1.5 text-sm font-medium text-ink">Who is it for?</legend>
            <div className="flex flex-wrap gap-x-6 gap-y-2">
              <Choice name={`${id}-who`} checked={who === "doctor"} onChange={() => setWho("doctor")} label="A doctor" hint="Opens with every number" />
              <Choice name={`${id}-who`} checked={who === "family"} onChange={() => setWho("family")} label="Family or a friend" hint="Opens in plain words" />
            </div>
          </fieldset>
          <fieldset>
            <legend className="mb-1.5 text-sm font-medium text-ink">Works for</legend>
            <div className="flex flex-wrap gap-x-6 gap-y-2">
              {DAYS.map((d) => <Choice key={d} name={`${id}-days`} checked={days === d} onChange={() => setDays(d)} label={d === 1 ? "1 day" : `${d} days`} />)}
            </div>
          </fieldset>
          {meta.note && (
            <label className="flex items-start gap-2.5 text-sm text-ink">
              <input type="checkbox" className="mt-0.5 accent-[color:var(--heart)]" checked={withNote} onChange={(e) => setWithNote(e.target.checked)} />
              <span>Include my symptom note</span>
            </label>
          )}
          <p className="max-w-[60ch] text-sm text-ink-2">
            Anyone with the link can open it, so send it only to them. It carries {list(["the ECG", "the reading", "its date",
              analysis.patient?.age != null || analysis.patient?.sex ? "the age and sex in the file" : "", meta.note && withNote ? "your note" : ""])},
            but no name and no file name. It is encrypted on this device, and our server can&apos;t read it. Stop it here whenever you like.
          </p>
          {problem && <p role="alert" className="text-sm font-medium text-heart">{problem}</p>}
          <button type="submit" className="btn-primary" disabled={busy || on === "asking"}>{busy ? "Making the link" : "Make the link"}</button>
        </form>
      )}
    </div>
  );
}

const list = (x: string[]) => { const w = x.filter(Boolean); return `${w.slice(0, -1).join(", ")} and ${w[w.length - 1]}`; };

function Choice({ label, hint, ...p }: { label: string; hint?: string; name: string; checked: boolean; onChange: () => void }) {
  return (
    <label className="flex cursor-pointer items-start gap-2.5 text-sm text-ink">
      <input type="radio" className="mt-0.5 accent-[color:var(--heart)]" {...p} />
      <span>{label}{hint && <span className="block text-ink-3">{hint}</span>}</span>
    </label>
  );
}

function Link({ s, fresh }: { s: MyShare; fresh: boolean }) {
  const [origin, setOrigin] = useState("");
  const [said, setSaid] = useState("");
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => setOrigin(window.location.origin), []);
  const url = origin ? shareUrl(s, origin) : "";
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setSaid("Copied");
    } catch {
      field.current?.select(); // no clipboard access: the link is selected, ready to copy by hand
      setSaid("Selected: copy it from here");
    }
  };
  const send = typeof navigator !== "undefined" && "share" in navigator;
  return (
    <li className="grid gap-4 border-b border-line pb-6 sm:grid-cols-[148px_minmax(0,1fr)]" data-testid="share-link">
      {url && <QrCode text={url} label="QR code that opens this reading" className="h-[148px] w-[148px]" />}
      <div className="min-w-0 space-y-2.5">
        <p className="font-medium text-ink" role={fresh ? "status" : undefined}>{fresh ? "Ready. " : ""}For {s.for === "doctor" ? "a doctor" : "family or a friend"}, until {formatDay(s.expiresAt.slice(0, 10))}</p>
        <p className="text-sm text-ink-3"><QrIcon size={14} aria-hidden className="mr-1 inline" />Scan the code, or send the link.</p>
        <input ref={field} readOnly className="field w-full font-mono text-[13px]" aria-label="The link" value={url} onFocus={(e) => e.target.select()} />
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn-secondary" onClick={() => void copy()}>{said === "Copied" ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />} Copy link</button>
          {send && <button type="button" className="btn-secondary" onClick={() => void navigator.share({ title: "An ECG reading", url }).catch(() => undefined)}><Send size={15} aria-hidden /> Send</button>}
          {sure ? (
            <button type="button" className="btn-primary" disabled={busy} onClick={async () => {
              setBusy(true);
              try { await stopShare(s); } catch (e) { setSaid(shareProblem(e, "stop")); setBusy(false); setSure(false); }
            }}>{busy ? "Stopping" : "Yes, stop it for everyone"}</button>
          ) : (
            <button type="button" className="btn-ghost" onClick={() => setSure(true)}><Link2Off size={15} aria-hidden /> Stop this link</button>
          )}
          <span role="status" className="text-sm text-ink-2">{said}</span>
        </div>
      </div>
    </li>
  );
}

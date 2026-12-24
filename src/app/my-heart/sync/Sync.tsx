"use client";
import "@/components/watch/watch.css";
import "@/components/sync/sync.css";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Check, LogOut, RefreshCw } from "lucide-react";
import { Dialog } from "@/components/keep/Dialog";
import { mutate, useKeepQuery } from "@/components/keep/useKeep";
import { KeySlip } from "@/components/sync/KeySlip";
import { Seal } from "@/components/sync/Seal";
import { Working } from "@/components/system/States";
import { getKeepStore, announceKeepChange } from "@/lib/keep/client";
import {
  AuthError, authMode, devSignIn, finishSignIn, forgetKey, freshSession, googleUrl, savedKey, saveKey, sendLink, signOut,
  supabaseReady, type AuthMode, type Session,
} from "@/lib/sync/auth";
import { WrongKey, formatKey, newRecoveryKey, parseKey, syncKey } from "@/lib/sync/crypto";
import {
  SyncError, checkKey, hasKeyCheck, removeAll, removeHere, sendAgain, syncNow, writeKeyCheck,
  type Item, type SyncProblem, type SyncResult,
} from "@/lib/sync/sync";

type Phase =
  | { k: "loading" }
  | { k: "off" }
  | { k: "signin"; mode: AuthMode; note?: string }
  | { k: "sent"; email: string }
  | { k: "newKey"; formatted: string; bytes: Uint8Array<ArrayBuffer> }
  | { k: "enterKey"; note?: string }
  | { k: "ready" };

const LAST = (a: string) => `cs-sync-last:${a}`;

/** Plain words for what went wrong, and what is still true: the readings are in this browser either way. */
function problemWords(p: SyncProblem): string {
  switch (p.k) {
    case "off": return p.said || "Sync isn’t answering right now. Your readings are still in this browser. Try again in a minute.";
    case "full": return `The account holds its limit of ${p.max} readings. Remove a synced copy you no longer need, or keep the rest in this browser only.`;
    case "gone": return p.said;
    case "net": return "The CardioSense service could not be reached. Your readings are still in this browser.";
    case "signedOut": return "Your sign-in ran out. Sign in again; nothing here was lost.";
  }
}

export default function Sync() {
  const router = useRouter(), pathname = usePathname(), params = useSearchParams();
  const [phase, setPhase] = useState<Phase>({ k: "loading" });
  const [session, setSession] = useState<Session | null>(null);
  const [key, setKey] = useState<CryptoKey | null>(null);
  const [busy, setBusy] = useState<null | { done: number; of: number }>(null);
  const [result, setResult] = useState<SyncResult | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [last, setLast] = useState<string | null>(null);
  const [trip, setTrip] = useState(0);
  const [showKey, setShowKey] = useState<string | null>(null);
  const [asking, setAsking] = useState<null | "remove">(null);
  const started = useRef(false);
  const q = useKeepQuery(async (s) => ({ readings: (await s.readings()).length, strips: (await s.strips()).length }), []);
  const here = q.state === "ready" ? q.data.readings + q.data.strips : 0;

  const fail = useCallback((e: unknown) => {
    if (e instanceof SyncError && e.problem.k === "signedOut") { void signOut(); setSession(null); setPhase({ k: "signin", mode: "supabase", note: problemWords(e.problem) }); return; }
    if (e instanceof SyncError) { setProblem(problemWords(e.problem)); return; }
    if (e instanceof WrongKey) { setPhase({ k: "enterKey", note: "The key kept in this browser no longer opens this account’s readings. Type the key from your slip." }); return; }
    setProblem("Something went wrong. Your readings are still in this browser. Try again.");
  }, []);

  const run = useCallback(async (s: Session, k: CryptoKey) => {
    setProblem(null); setBusy({ done: 0, of: 0 });
    try {
      const store = await getKeepStore();
      const r = await syncNow(store, k, s.token, s.account, (done, of) => setBusy({ done, of }));
      setResult(r);
      if (r.added || r.updated) announceKeepChange();
      const when = new Date().toISOString();
      try { localStorage.setItem(LAST(s.account), when); } catch { /* private mode */ }
      setLast(when);
      if (r.sent || r.added || r.updated) setTrip((n) => n + 1);
    } catch (e) {
      fail(e);
    } finally {
      setBusy(null);
    }
  }, [fail]);

  /** Signed in: does the account have a key yet, and does this browser hold it? */
  const unlock = useCallback(async (s: Session) => {
    setSession(s);
    try { setLast(localStorage.getItem(LAST(s.account))); } catch { /* nothing */ }
    try {
      const kept = savedKey(s.account);
      const has = await hasKeyCheck(s.token);
      if (kept) {
        const bytes = await parseKey(kept);
        if (bytes) {
          const k = await syncKey(bytes, s.account);
          if (has) await checkKey(k, s.token); else await writeKeyCheck(k, s.token);  // emptied elsewhere: the same key again
          setKey(k); setPhase({ k: "ready" }); void run(s, k);
          return;
        }
        forgetKey(s.account);
      }
      if (has) { setPhase({ k: "enterKey" }); return; }
      const bytes = newRecoveryKey();
      setPhase({ k: "newKey", formatted: await formatKey(bytes), bytes });
    } catch (e) {
      if (e instanceof WrongKey) { forgetKey(s.account); setPhase({ k: "enterKey", note: "The key kept in this browser doesn’t open this account’s readings. Type the key from your slip." }); return; }
      setPhase({ k: "ready" }); fail(e);
    }
  }, [fail, run]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    (async () => {
      const back = params.has("code") || params.has("error") || params.has("error_description");
      if (back) {
        try {
          const s = await finishSignIn(new URLSearchParams(params.toString()));
          router.replace(pathname, { scroll: false });
          if (s) return unlock(s);
        } catch (e) {
          router.replace(pathname, { scroll: false });
          setPhase({ k: "signin", mode: "supabase", note: e instanceof AuthError ? e.message : "Signing in did not finish. Try again." });
          return;
        }
      }
      const s = await freshSession();
      if (s) return unlock(s);
      const mode = await authMode();
      setPhase(mode === "off" ? { k: "off" } : { k: "signin", mode });
    })();
  }, [params, pathname, router, unlock]);

  if (phase.k === "loading" || q.state === "loading") return <Working label="Opening sync" />;
  const ready = phase.k === "ready";

  return (
    <div className="wt sy">
      <div>
        <Link href="/my-heart" className="wt-back">Back to My heart</Link>
        <header className="wt-open">
          <div className="space-y-4">
            <h1 className="display-l text-ink">The same heart on every device</h1>
            <p className="lede">Your readings live in this browser. Sync keeps a sealed copy on our server, so your phone and laptop show the same timeline. It is locked with a key only you hold: we can’t open it, and nobody can reset it.</p>
            <p className="wt-fine">Nothing else on CardioSense needs an account. Reading an ECG, the demos and My heart itself all work without one.</p>
          </div>
          <Seal trip={trip} here={here} there={result?.onServer ?? 0} />
        </header>
      </div>

      {problem && !ready && <p role="alert" className="sy-problem">{problem}</p>}
      <ol className="sy-steps">
        <Step n={1} title="Sign in" done={!!session} current={phase.k === "signin" || phase.k === "sent" || phase.k === "off"}
          summary={session ? <>Signed in{session.email ? <> as <b>{session.email}</b></> : session.how === "dev" ? <> locally as <b>{session.account}</b></> : null}</> : null}>
          {phase.k === "off" && <Off />}
          {phase.k === "signin" && <SignIn mode={phase.mode} note={phase.note} onSent={(email) => setPhase({ k: "sent", email })} onSession={unlock} />}
          {phase.k === "sent" && (
            <div className="sy-sent" role="status">
              <p className="title-item">Check your e-mail</p>
              <p>A sign-in link is on its way to <b>{phase.email}</b>. Open it in this browser on this device: the link only works where it was asked for.</p>
              <button type="button" className="wt-plain" onClick={() => setPhase({ k: "signin", mode: "supabase" })}>Use another address</button>
            </div>
          )}
        </Step>

        <Step n={2} title="Your recovery key" done={ready} current={phase.k === "newKey" || phase.k === "enterKey"}
          summary={ready ? <>Kept in this browser. <button type="button" className="sy-link" onClick={async () => setShowKey(session && savedKey(session.account))}>Show it</button></> : null}>
          {phase.k === "newKey" && session && (
            <NewKey formatted={phase.formatted} account={session.email}
              onKept={async () => {
                setProblem(null);
                if (await hasKeyCheck(session.token)) { setPhase({ k: "enterKey", note: "Another device set this account up a moment ago. Type the key it showed." }); return; }
                const k = await syncKey(phase.bytes, session.account);
                await writeKeyCheck(k, session.token);
                saveKey(session.account, phase.formatted);
                setKey(k); setPhase({ k: "ready" }); void run(session, k);
              }} onError={fail} />
          )}
          {phase.k === "enterKey" && session && (
            <EnterKey note={phase.note} onKey={async (bytes, formatted) => {
                setProblem(null);
              const k = await syncKey(bytes, session.account);
              await checkKey(k, session.token);
              saveKey(session.account, formatted);
              setKey(k); setPhase({ k: "ready" }); void run(session, k);
            }} onError={fail} />
          )}
        </Step>

        <Step n={3} title="Keep in sync" done={false} current={ready}>
          {ready && session && key && (
            <div className="sy-now">
              <div className="sy-state" aria-live="polite">
                {busy ? (
                  <p className="title-item"><RefreshCw size={18} aria-hidden className="sy-spin" /> Syncing{busy.of ? ` · ${busy.done} of ${busy.of}` : "…"}</p>
                ) : (
                  <p className="title-item">{problem ? "Not synced just now" : last ? <>Synced <Ago iso={last} /></> : "Ready"}</p>
                )}
                {problem && <p role="alert" className="sy-problem">{problem}</p>}
                {result && !busy && !problem && <Outcome r={result} />}
              </div>
              <div className="sy-acts">
                <button type="button" className="btn-primary" disabled={!!busy} onClick={() => run(session, key)}><RefreshCw size={16} aria-hidden /> Sync now</button>
                <button type="button" className="wt-plain" onClick={async () => { await signOut(); setSession(null); setKey(null); setResult(null); setPhase({ k: "signin", mode: await authMode() }); }}>
                  <LogOut size={15} aria-hidden /> Sign out on this device
                </button>
              </div>
              {result && result.elsewhere.length > 0 && (
                <Elsewhere items={result.elsewhere}
                  onRemove={async () => { await mutate((s) => removeHere(s, session.account, result.elsewhere)); setResult({ ...result, elsewhere: [] }); }}
                  onSend={() => { sendAgain(session.account, result.elsewhere.map((i) => i.id)); void run(session, key); }} />
              )}
              <p className="sy-fine">
                Pictures of printouts stay on the device that took them. The server keeps up to {result?.max ?? 50} readings and watch strips per account.{" "}
                <button type="button" className="sy-link" onClick={() => setAsking("remove")}>Remove every synced copy</button>
              </p>
            </div>
          )}
        </Step>
      </ol>

      {showKey && (
        <Dialog title="Your recovery key" onClose={() => setShowKey(null)} className="sy-dialog">
          <KeySlip formatted={showKey} account={session?.email} />
        </Dialog>
      )}
      {asking === "remove" && session && (
        <Dialog title="Remove every synced copy?" onClose={() => setAsking(null)}>
          <p>The sealed copies leave our server. Every device keeps the readings it has; they just stop syncing until you sync again.</p>
          <div className="kp-dialog-acts">
            <button type="button" className="btn-ghost" onClick={() => setAsking(null)}>Keep them</button>
            <button type="button" className="btn-primary" onClick={async () => {
              setAsking(null);
              try {
                await removeAll(session.token, session.account);
                forgetKey(session.account);
                setResult(null); setKey(null); setProblem(null); setLast(null);
                try { localStorage.removeItem(LAST(session.account)); } catch { /* nothing */ }
                await unlock(session);                                       // a fresh start: a new key to keep
              } catch (e) { fail(e); }
            }}>Remove them</button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

function Step({ n, title, done, current, summary, children }: { n: number; title: string; done: boolean; current: boolean; summary?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <li className="sy-step" data-done={done || undefined} data-current={current || undefined} aria-current={current ? "step" : undefined}>
      <span className="sy-n" aria-hidden>{done ? <Check size={16} strokeWidth={2.6} /> : n}</span>
      <div className="sy-step-body">
        <h2 className="display-m">{title}</h2>
        {done && summary && <p className="sy-summary">{summary}</p>}
        {current && children}
      </div>
    </li>
  );
}

function Off() {
  return (
    <div className="sy-off">
      <p className="title-item">Sync isn’t set up on this server yet</p>
      <p>Everything else works, and your readings stay safe in this browser. To move them by hand meanwhile, export a file from My heart and open it on the other device.</p>
      <Link href="/my-heart#keep-data-h" className="btn-secondary">Export from My heart <ArrowRight size={15} aria-hidden /></Link>
    </div>
  );
}

function SignIn({ mode, note, onSent, onSession }: { mode: AuthMode; note?: string; onSent: (email: string) => void; onSession: (s: Session) => void }) {
  const [email, setEmail] = useState(""), [err, setErr] = useState<string | null>(null), [wait, setWait] = useState(false);
  const [dev, setDev] = useState("me");
  const back = typeof window !== "undefined" ? `${window.location.origin}/my-heart/sync` : "";
  const real = supabaseReady() && mode === "supabase";
  const go = async (f: () => Promise<void>) => { setErr(null); setWait(true); try { await f(); } catch (e) { setErr(e instanceof AuthError ? e.message : "That didn’t work. Try again."); } finally { setWait(false); } };
  return (
    <div className="sy-in">
      {note && <p role="alert" className="sy-problem">{note}</p>}
      {real ? (
        <>
          <form className="sy-mail" onSubmit={(e) => { e.preventDefault(); void go(async () => { await sendLink(email.trim(), back); onSent(email.trim()); }); }}>
            <label htmlFor="sy-email">E-mail address</label>
            <div>
              <input id="sy-email" className="field" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" aria-describedby={err ? "sy-in-err" : undefined} />
              <button type="submit" className="btn-primary" disabled={wait}>Send me a link</button>
            </div>
          </form>
          <p className="sy-or"><span>or</span></p>
          <button type="button" className="btn-secondary sy-google" disabled={wait} onClick={() => go(async () => { window.location.assign(await googleUrl(back)); })}>
            <GoogleG /> Continue with Google
          </button>
          <p className="sy-fine">No password to remember. We keep only the account’s id; your e-mail address stays with the sign-in service.</p>
        </>
      ) : mode === "development" ? (
        <form className="sy-mail" onSubmit={(e) => { e.preventDefault(); void go(async () => onSession(await devSignIn(dev.trim() || "me"))); }}>
          <p className="sy-fine">This server runs in development mode: a local sign-in stands in for the e-mail link and Google, and a real server refuses it.</p>
          <label htmlFor="sy-dev">A name for this test account</label>
          <div>
            <input id="sy-dev" className="field" value={dev} maxLength={64} pattern="[A-Za-z0-9_\-]+" onChange={(e) => setDev(e.target.value)} />
            <button type="submit" className="btn-primary" disabled={wait}>Sign in locally</button>
          </div>
        </form>
      ) : (
        <Off />
      )}
      {err && <p id="sy-in-err" role="alert" className="sy-problem">{err}</p>}
    </div>
  );
}

function NewKey({ formatted, account, onKept, onError }: { formatted: string; account?: string; onKept: () => Promise<void>; onError: (e: unknown) => void }) {
  const [typed, setTyped] = useState(""), [wait, setWait] = useState(false);
  const lastGroup = formatted.split("-").pop()!;
  const ok = typed.trim().toUpperCase().replace(/O/g, "0").replace(/[IL]/g, "1") === lastGroup;
  return (
    <div className="sy-key">
      <p className="sy-say">This key locks every reading before it leaves this browser. Keep it somewhere that isn’t this device: printed with your papers, or in a password manager. <b>If it is lost, nobody can reset it</b>, and the synced copies can’t be opened; the readings on your devices stay.</p>
      <KeySlip formatted={formatted} account={account} />
      <form className="sy-confirm" onSubmit={async (e) => { e.preventDefault(); if (!ok) return; setWait(true); try { await onKept(); } catch (x) { onError(x); } finally { setWait(false); } }}>
        <label htmlFor="sy-last">To show you have it, type the last group (14)</label>
        <div>
          <input id="sy-last" className="field font-mono" value={typed} maxLength={6} autoComplete="off" spellCheck={false} onChange={(e) => setTyped(e.target.value)} aria-invalid={typed.length >= 4 && !ok} />
          <button type="submit" className="btn-primary" disabled={!ok || wait}>I’ve kept it, start syncing</button>
        </div>
        {typed.length >= 4 && !ok && <p className="sy-problem" role="alert">That isn’t the last group. Look at line 14 on the slip.</p>}
      </form>
    </div>
  );
}

function EnterKey({ note, onKey, onError }: { note?: string; onKey: (b: Uint8Array<ArrayBuffer>, formatted: string) => Promise<void>; onError: (e: unknown) => void }) {
  const [text, setText] = useState(""), [err, setErr] = useState<string | null>(null), [wait, setWait] = useState(false);
  return (
    <form className="sy-key" onSubmit={async (e) => {
      e.preventDefault(); setErr(null);
      const b = await parseKey(text);
      if (!b) { setErr("That doesn’t look like a whole key: it should be 14 groups of four, and one character may be mistyped. Check it against your slip."); return; }
      setWait(true);
      try { await onKey(b, await formatKey(b)); }
      catch (x) { if (x instanceof WrongKey) setErr("That key is a real key, but not this account’s. Check you signed in with the same account as on your other device."); else onError(x); }
      finally { setWait(false); }
    }}>
      {note && <p role="alert" className="sy-problem">{note}</p>}
      <p className="sy-say">This account already keeps readings in sync. Type the recovery key from your slip; capitals, spaces and dashes don’t matter.</p>
      <label htmlFor="sy-key">Recovery key</label>
      <textarea id="sy-key" className="field font-mono sy-keybox" rows={3} value={text} spellCheck={false} autoComplete="off" autoCapitalize="characters"
        placeholder="XXXX-XXXX-XXXX-…" onChange={(e) => setText(e.target.value)} aria-invalid={!!err} aria-describedby={err ? "sy-key-err" : undefined} />
      {err && <p id="sy-key-err" role="alert" className="sy-problem">{err}</p>}
      <div className="sy-acts"><button type="submit" className="btn-primary" disabled={wait || text.trim().length < 20}>Open my readings</button></div>
      <p className="sy-fine">Lost the key? It can’t be reset. You can still remove the synced copies and start again with a new key; the readings on each device stay.</p>
    </form>
  );
}

function Outcome({ r }: { r: SyncResult }) {
  const parts: string[] = [];
  if (r.added) parts.push(`${r.added} brought here`);
  if (r.updated) parts.push(`${r.updated} updated from another device`);
  if (r.sent) parts.push(`${r.sent} sent`);
  if (r.removed) parts.push(`${r.removed} removed from sync, as here`);
  const said = parts.length ? `${parts.join(" · ")}.` : "Everything was already the same.";
  return (
    <div className="sy-outcome">
      <p>{said} {r.onServer > 0 && <span className="sy-count">{r.onServer} of {r.max} kept in sync.</span>}</p>
      {r.kept > 0 && <p>{r.kept} changed on two devices at once; this device’s version was kept.</p>}
      {r.notSent > 0 && <p className="sy-problem">{r.notSent} not sent: the account is full. They stay in this browser.</p>}
      {r.tooLarge.length > 0 && <p className="sy-problem">Too large to sync, kept in this browser: {r.tooLarge.join(", ")}.</p>}
      {r.unreadable > 0 && <p className="sy-problem">{r.unreadable} synced {r.unreadable === 1 ? "copy" : "copies"} could not be read here. A newer CardioSense may have made {r.unreadable === 1 ? "it" : "them"}.</p>}
    </div>
  );
}

function Elsewhere({ items, onRemove, onSend }: { items: Item[]; onRemove: () => void; onSend: () => void }) {
  const n = items.length;
  return (
    <div className="sy-else" role="group" aria-labelledby="sy-else-h">
      <p id="sy-else-h" className="title-item">{n === 1 ? "One reading was" : `${n} readings were`} removed on another device</p>
      <p>{items.slice(0, 4).map((i) => i.title).join(", ")}{n > 4 ? ` and ${n - 4} more` : ""}. {n === 1 ? "It is" : "They are"} still here, and won’t be sent again unless you say so.</p>
      <div className="sy-acts">
        <button type="button" className="btn-secondary" onClick={onRemove}>Remove here too</button>
        <button type="button" className="wt-plain" onClick={onSend}>Keep and sync again</button>
      </div>
    </div>
  );
}

function Ago({ iso }: { iso: string }) {
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 30_000); return () => clearInterval(t); }, []);
  const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
  const words = s < 45 ? "just now" : s < 3600 ? `${Math.round(s / 60)} min ago` : s < 86_400 ? `${Math.round(s / 3600)} h ago`
    : new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  return <time dateTime={iso}>{words}</time>;
}

function GoogleG() {
  return (
    <svg viewBox="0 0 18 18" width="17" height="17" aria-hidden>
      <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92a8.78 8.78 0 0 0 2.68-6.62z" />
      <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18z" />
      <path fill="#FBBC05" d="M3.97 10.72a5.4 5.4 0 0 1 0-3.44V4.95H.96a9 9 0 0 0 0 8.1l3.01-2.33z" />
      <path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58A9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58z" />
    </svg>
  );
}

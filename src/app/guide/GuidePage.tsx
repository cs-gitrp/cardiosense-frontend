"use client";
/** /guide: a conversation with CardioBot, about hearts and this site, or about one reading put on the table. */
import "@/components/guide/guide.css";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { FileHeart, X } from "lucide-react";
import { Bot, type Mood } from "@/components/guide/Bot";
import { GuideChat } from "@/components/guide/GuideChat";
import { AppointmentCard } from "@/components/guide/AppointmentCard";
import { formatDay, useKeepQuery, type Loaded as KeepLoaded } from "@/components/keep/useKeep";
import type { ReadingMeta } from "@/lib/keep/types";
import { sampleTitle } from "@/components/reading/DemoPicker";
import { ErrorState } from "@/components/system/States";
import { Popover } from "@/components/ui/Popover";
import { getSampleAnalysis, getSamples } from "@/lib/cardiosense/client";
import type { Analysis, Sample } from "@/lib/cardiosense/types";
import type { GuideSource } from "@/lib/guide/client";
import { useGuideChat } from "@/lib/guide/useGuideChat";
import { lostBeats } from "@/lib/see";
import { useT } from "@/lib/i18n/useT";
import { useLang, useLens } from "@/lib/prefs/useLens";

type Loaded = { k: "none" } | { k: "loading" } | { k: "error"; error: unknown; retry: () => void } | { k: "ready"; source: GuideSource; title: string; href: string; savedId?: string };

/** Ways in, for someone who doesn't know what to ask. Each is a question CardioBot can answer from its library. */
const OPENERS: { about: string; ask: string[] }[] = [
  { about: "Hearts", ask: ["What does an ECG actually measure?", "What is atrial fibrillation?", "Does sleep matter for my heart?"] },
  { about: "This site", ask: ["How do I take a good photo of my ECG?", "Where are my readings kept?", "When does CardioSense say it can't tell?"] },
];
const DOING: Record<Mood, string> = { idle: "Here when you need me", listen: "Listening", think: "Looking it up", talk: "Talking", no: "Not one for me", care: "Please get help first" };

export default function GuidePage() {
  const t = useT();
  const lens = useLens(), lang = useLang();
  const router = useRouter(), pathname = usePathname(), params = useSearchParams();
  const demo = params.get("demo"), saved = params.get("saved");
  const [samples, setSamples] = useState<Sample[] | null>(null), [samplesLive, setSamplesLive] = useState(true);
  const [loaded, setLoaded] = useState<Loaded>({ k: demo || saved ? "loading" : "none" });
  const [mood, setMood] = useState<Mood>("idle");
  const savedList = useKeepQuery((s) => s.readings(), []);

  useEffect(() => {
    const c = new AbortController();
    getSamples({ signal: c.signal })
      .then((s) => { setSamples(s); setSamplesLive(true); })
      .catch(async () => {
        if (c.signal.aborted) return;
        try {
          const r = await fetch("/examples/samples.json");
          setSamples(r.ok ? await r.json() : []);
        } catch { setSamples([]); }
        setSamplesLive(false);
      });
    return () => c.abort();
  }, []);

  const load = useCallback(async () => {
    if (!demo && !saved) { setLoaded({ k: "none" }); return; }
    setLoaded({ k: "loading" });
    try {
      if (demo) {
        const a: Analysis = await getSampleAnalysis(demo);
        setLoaded({ k: "ready", source: { kind: "demo", id: demo, analysis: a }, title: demo, href: `/read?demo=${encodeURIComponent(demo)}` });
      } else if (saved) {
        const { getKeepStore } = await import("@/lib/keep/client");
        const r = await (await getKeepStore()).reading(saved);
        if (!r) throw new Error("not found");
        setLoaded({ k: "ready", source: { kind: "reading", analysis: r.analysis }, title: r.meta.title, href: `/my-heart/r/${r.meta.id}`, savedId: r.meta.id });
      }
    } catch (e) {
      setLoaded({ k: "error", error: e, retry: () => void load() });
    }
  }, [demo, saved]);
  useEffect(() => { void load(); }, [load]);

  // a demo opened before the list arrived gets its proper name once it is here
  const sample = demo ? samples?.find((s) => s.name === demo) : undefined;
  const title = loaded.k !== "ready" ? "" : sample ? sampleTitle(sample) : loaded.title;
  const general = loaded.k === "none";
  const chat = useGuideChat(loaded.k === "ready" ? loaded.source : general ? "general" : null, lens, lang, pathname);
  const pick = (q: string) => router.push(`${pathname}?${q}`);
  const begun = chat.turns.length > 1 || (chat.busy && chat.turns.length > 0);
  const tools = <Attach samples={samples} live={samplesLive} saved={savedList} onDemo={(n) => pick(`demo=${encodeURIComponent(n)}`)} onSaved={(id) => pick(`saved=${encodeURIComponent(id)}`)} />;

  return (
    <div className="gp" data-begun={begun || undefined}>
      <aside className="gp-self">
        <Bot mood={mood} size={300} className="gp-bot" />
        <p className="gp-doing" aria-hidden>{chat.error ? "I can’t get through just now" : DOING[mood]}</p>
      </aside>
      <div className="gp-talk">
        <header>
          <h1 className={begun ? "title-sub" : "display-l"}>{begun ? "CardioBot" : general ? "Ask me about hearts" : "Let’s look at this one"}</h1>
          {!begun && <p className="lede">{general
            ? "I’m CardioBot. I explain ECGs, everyday heart habits and how this site works, in plain words. I show where every answer comes from, and I say so when I don’t know."
            : "I’ve read this recording’s results. Ask what they mean, what a wave is, or what to tell your doctor. Every number I give comes from it."}</p>}
          {!begun && <p className="gp-limits">What I won&rsquo;t do: diagnose, advise on medicines, or stand in for a doctor or an ambulance. <Link href="/limits" className="pen-link">The limits</Link></p>}
        </header>
        {loaded.k !== "none" && (
          <div className="gp-about">
            <FileHeart size={22} aria-hidden />
            <p>{loaded.k === "ready" ? <><small>{t("guide.page.about")}</small><b>{title}</b></> : loaded.k === "loading" ? t("guide.page.loadingReading") : "That reading didn’t open"}</p>
            {loaded.k === "ready" && <Link href={loaded.href} className="pen-link">{t("guide.page.openReading")}</Link>}
            <Link href={pathname} className="gp-drop" aria-label="Take this reading off the table"><X size={18} aria-hidden /></Link>
          </div>
        )}
        {loaded.k === "error" ? <ErrorState error={loaded.error} onRetry={loaded.retry} /> : (
          <>
            <GuideChat chat={chat} wide general={general} lost={loaded.k === "ready" ? lostBeats(loaded.source.analysis) : null} onMood={setMood} tools={tools} />
            {general && !begun && (
              <div className="gp-openers">
                {OPENERS.map((o) => (
                  <section key={o.about} aria-labelledby={`op-${o.about}`}>
                    <h2 id={`op-${o.about}`}>{o.about}</h2>
                    <ul>{o.ask.map((q) => <li key={q}><button type="button" onClick={() => chat.send(q)}>{q}</button></li>)}</ul>
                  </section>
                ))}
              </div>
            )}
          </>
        )}
        {loaded.k === "ready" && <div className="gp-appt"><AppointmentCard source={loaded.source} savedId={loaded.savedId} /></div>}
      </div>
    </div>
  );
}

/** Put a reading on the table: one kept in My heart, or a demo. */
function Attach({ samples, live, saved, onDemo, onSaved }: {
  samples: Sample[] | null; live: boolean; saved: KeepLoaded<ReadingMeta[]>; onDemo: (name: string) => void; onSaved: (id: string) => void;
}) {
  const t = useT();
  const close = () => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
  return (
    <Popover align="start" up label="Choose a reading to talk about" trigger={({ props }) => (
      <button type="button" {...props} className="gp-attach"><FileHeart size={16} aria-hidden /> Talk about a reading</button>
    )}>
      <div className="gp-pick">
        <p>{t("guide.page.saved")}</p>
        {saved.state === "loading" && <small role="status">{t("guide.page.loadingList")}</small>}
        {saved.state === "error" && <small>{t("guide.page.savedError")}</small>}
        {saved.state === "ready" && (saved.data.length
          ? <ul>{saved.data.slice(0, 12).map((r) => <li key={r.id}><button type="button" onClick={() => { close(); onSaved(r.id); }}>{r.title}<small>{formatDay(r.recordedAt ?? r.savedAt)}</small></button></li>)}</ul>
          : <small>{t("guide.page.savedNone")}</small>)}
        <p>{t("guide.page.demos")}</p>
        {!live && <small>{t("guide.page.unavailable")}</small>}
        {!samples ? <small role="status">{t("guide.page.loadingList")}</small>
          : live && <ul>{samples.map((s) => <li key={s.name}><button type="button" onClick={() => { close(); onDemo(s.name); }}>{sampleTitle(s)}</button></li>)}</ul>}
      </div>
    </Popover>
  );
}

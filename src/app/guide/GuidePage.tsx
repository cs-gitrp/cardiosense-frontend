"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, BookmarkCheck, FlaskConical, MessageCircleQuestion } from "lucide-react";
import { GuideChat } from "@/components/guide/GuideChat";
import { AppointmentCard } from "@/components/guide/AppointmentCard";
import { formatDay, useKeepQuery, type Loaded as KeepLoaded } from "@/components/keep/useKeep";
import type { ReadingMeta } from "@/lib/keep/types";
import { sampleTitle } from "@/components/reading/DemoPicker";
import { ErrorState, Working } from "@/components/system/States";
import { getSampleAnalysis, getSamples } from "@/lib/cardiosense/client";
import type { Analysis, Sample } from "@/lib/cardiosense/types";
import type { GuideSource } from "@/lib/guide/client";
import { useGuideChat } from "@/lib/guide/useGuideChat";
import { useT } from "@/lib/i18n/useT";
import { useLang, useLens } from "@/lib/prefs/useLens";
import { cn } from "@/lib/utils";

type Loaded = { k: "none" } | { k: "loading" } | { k: "error"; error: unknown; retry: () => void } | { k: "ready"; source: GuideSource; title: string; href: string; savedId?: string };

/** /guide: the guide as a full page, about any demo reading or one saved in My heart. */
export default function GuidePage() {
  const t = useT();
  const lens = useLens();
  const lang = useLang();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const demo = params.get("demo");
  const saved = params.get("saved");
  const [samples, setSamples] = useState<Sample[] | null>(null);
  const [samplesLive, setSamplesLive] = useState(true);
  const [loaded, setLoaded] = useState<Loaded>({ k: "none" });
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
        const s = samples?.find((x) => x.name === demo);
        setLoaded({ k: "ready", source: { kind: "demo", id: demo, analysis: a }, title: s ? sampleTitle(s) : demo, href: `/read?demo=${encodeURIComponent(demo)}` });
      } else if (saved) {
        const { getKeepStore } = await import("@/lib/keep/client");
        const r = await (await getKeepStore()).reading(saved);
        if (!r) throw new Error("not found");
        setLoaded({ k: "ready", source: { kind: "reading", analysis: r.analysis }, title: r.meta.title, href: `/my-heart/r/${r.meta.id}`, savedId: r.meta.id });
      }
    } catch (e) {
      setLoaded({ k: "error", error: e, retry: () => void load() });
    }
    // samples only improve the title
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demo, saved]);
  useEffect(() => { void load(); }, [load]);

  // a demo opened before the list arrived gets its proper name once it is here
  const sample = demo ? samples?.find((s) => s.name === demo) : undefined;
  const title = loaded.k !== "ready" ? "" : sample ? sampleTitle(sample) : loaded.title;
  const source = loaded.k === "ready" ? loaded.source : null;
  const chat = useGuideChat(source, lens, lang);
  const pick = (q: string) => router.push(`${pathname}?${q}`);

  return (
    <div className="space-y-6">
      <header className="max-w-2xl">
        <h1 className="display-m flex items-center gap-2.5 text-ink"><MessageCircleQuestion size={26} className="text-heart" aria-hidden /> {t("guide.page.title")}</h1>
        <p className="mt-2 text-ink-2">{t("guide.page.intro")}</p>
      </header>

      {loaded.k === "none" && (
        <Picker samples={samples} samplesLive={samplesLive} saved={savedList} onDemo={(n) => pick(`demo=${encodeURIComponent(n)}`)} onSaved={(id) => pick(`saved=${encodeURIComponent(id)}`)} />
      )}
      {loaded.k === "loading" && <Working label={t("guide.page.loadingReading")} />}
      {loaded.k === "error" && (
        <ErrorState error={loaded.error} onRetry={loaded.retry}>
          <Link href={pathname} className="btn-secondary"><ArrowLeft size={15} aria-hidden /> {t("guide.page.change")}</Link>
        </ErrorState>
      )}
      {loaded.k === "ready" && (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
          <section className="panel flex h-[min(78dvh,760px)] min-h-[480px] flex-col overflow-hidden !p-0" aria-label={t("guide.title")}>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
              <div className="min-w-0">
                <p className="label-mono">{t("guide.page.about")}</p>
                <p className="truncate font-display font-semibold text-ink">{title}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link href={loaded.href} className="btn-secondary !py-1.5 text-[13px]">{t("guide.page.openReading")} <ArrowRight size={14} aria-hidden /></Link>
                <Link href={pathname} className="btn-ghost !py-1.5 text-[13px]">{t("guide.page.change")}</Link>
              </div>
            </div>
            <GuideChat chat={chat} className="min-h-0 flex-1" />
          </section>
          <div>
            <AppointmentCard source={loaded.source} savedId={loaded.savedId} />
          </div>
        </div>
      )}
    </div>
  );
}

function Picker({ samples, samplesLive, saved, onDemo, onSaved }: {
  samples: Sample[] | null; samplesLive: boolean;
  saved: KeepLoaded<ReadingMeta[]>;
  onDemo: (name: string) => void; onSaved: (id: string) => void;
}) {
  const t = useT();
  const item = "flex w-full items-center gap-3 rounded-[12px] border border-line bg-surface px-4 py-3 text-left hover:border-heart focus-visible:outline focus-visible:outline-2 focus-visible:outline-heart";
  const sorted = useMemo(() => samples ?? [], [samples]);
  return (
    <div className="space-y-6">
      <h2 className="font-display text-lg font-semibold text-ink">{t("guide.page.pick")}</h2>
      <section aria-labelledby="guide-saved">
        <h3 id="guide-saved" className="label-mono mb-2">{t("guide.page.saved")}</h3>
        {saved.state === "loading" && <p className="text-sm text-ink-3">{t("guide.page.loadingList")}</p>}
        {saved.state === "error" && <p className="text-sm text-ink-2">{t("guide.page.savedError")}</p>}
        {saved.state === "ready" && (saved.data.length ? (
          <ul className="grid gap-2 sm:grid-cols-2">
            {saved.data.slice(0, 12).map((r) => (
              <li key={r.id}>
                <button type="button" className={item} onClick={() => onSaved(r.id)}>
                  <BookmarkCheck size={17} className="shrink-0 text-heart" aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-ink">{r.title}</span>
                    <span className="block text-xs text-ink-3">{formatDay(r.recordedAt ?? r.savedAt)}</span>
                  </span>
                  <ArrowRight size={15} className="shrink-0 text-ink-3" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-ink-2">{t("guide.page.savedNone")}</p>)}
      </section>
      <section aria-labelledby="guide-demos">
        <h3 id="guide-demos" className="label-mono mb-2">{t("guide.page.demos")}</h3>
        {!samplesLive && <p className="mb-2 text-sm text-ink-2">{t("guide.page.unavailable")}</p>}
        {samples === null ? <p className="text-sm text-ink-3">{t("guide.page.loadingList")}</p> : (
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {sorted.map((s) => (
              <li key={s.name}>
                <button type="button" className={cn(item, !samplesLive && "opacity-60")} disabled={!samplesLive} onClick={() => onDemo(s.name)}>
                  <FlaskConical size={17} className="shrink-0 text-ink-3" aria-hidden />
                  <span className="min-w-0 flex-1 truncate text-ink">{sampleTitle(s)}</span>
                  <span className="chip shrink-0">{t("guide.page.demoBadge")}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

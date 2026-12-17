"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Activity, ArrowRight, AudioLines, HeartPulse, Orbit } from "lucide-react";
import type { Analysis } from "@/lib/cardiosense/types";
import { SeeYourHeart } from "@/components/see";
import { useT } from "@/lib/i18n/useT";

export const SEE_EXAMPLE = "/examples/ptbxl00057_norm.json";

type State = { k: "loading" } | { k: "ready"; a: Analysis } | { k: "error" };

/** /see: what the three See tools do, on the stored normal example, and the way to use them on your own ECG. */
export default function SeeDemo() {
  const t = useT();
  const [s, setS] = useState<State>({ k: "loading" });
  const load = useCallback(async () => {
    setS({ k: "loading" });
    try {
      const r = await fetch(SEE_EXAMPLE);
      if (!r.ok) throw new Error(String(r.status));
      setS({ k: "ready", a: await r.json() });
    } catch {
      setS({ k: "error" });
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const tools = [
    { icon: HeartPulse, text: t("see.page.heart") },
    { icon: Orbit, text: t("see.page.loop") },
    { icon: AudioLines, text: t("see.page.hear") },
  ];
  return (
    <div className="space-y-6">
      <header className="space-y-3">
        <p className="label-mono">{t("see.title")}</p>
        <h1 className="display-l text-ink">{t("see.page.title")}</h1>
        <p className="max-w-3xl text-ink-2">{t("see.page.lead")}</p>
        <ul className="grid gap-3 md:grid-cols-3">
          {tools.map(({ icon: Icon, text }) => (
            <li key={text} className="panel flex gap-3 p-4 text-sm text-ink-2">
              <Icon size={20} className="mt-0.5 shrink-0 text-heart" aria-hidden />
              <span>{text}</span>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <Link href="/read" className="btn-primary">
            {t("see.page.readOwn")} <ArrowRight size={16} aria-hidden />
          </Link>
          <span className="chip"><Activity size={13} aria-hidden /> {t("see.page.example")}</span>
        </div>
      </header>

      {s.k === "loading" && <p className="text-sm text-ink-3" role="status">{t("see.page.loading")}</p>}
      {s.k === "error" && (
        <div className="panel space-y-3 p-5" role="alert">
          <p className="text-sm text-ink">{t("see.page.error")}</p>
          <button type="button" className="btn-secondary" onClick={() => void load()}>{t("see.page.retry")}</button>
        </div>
      )}
      {s.k === "ready" && <SeeYourHeart analysis={s.a} showTitle={false} />}
    </div>
  );
}

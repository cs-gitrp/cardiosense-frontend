"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { Analysis, Sample } from "@/lib/cardiosense/types";
import { getSampleAnalysis } from "@/lib/cardiosense/client";
import { SeeYourHeart } from "@/components/see";
import { Theatre } from "@/components/see/Theatre";
import { buildSee } from "@/lib/see";
import { useT } from "@/lib/i18n/useT";

export const SEE_EXAMPLE = "/examples/ptbxl00057_norm.json";
const STORED = "ptbxl00057_norm";

type State = { k: "loading" } | { k: "ready"; a: Analysis; name: string } | { k: "error" };
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** /see: one real heart on a dark stage, beating at its own recorded moments, then the same beat taken apart. The stored
 *  normal ECG needs no server; the other ten are read live. */
export default function SeeDemo() {
  const t = useT();
  const [s, setS] = useState<State>({ k: "loading" });
  const [samples, setSamples] = useState<Sample[]>([]);
  const [going, setGoing] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const run = useRef<AbortController | null>(null);

  const load = useCallback(async () => {
    setS({ k: "loading" });
    try {
      const r = await fetch(SEE_EXAMPLE);
      if (!r.ok) throw new Error(String(r.status));
      setS({ k: "ready", a: await r.json(), name: STORED });
    } catch {
      setS({ k: "error" });
    }
  }, []);
  useEffect(() => { void load(); return () => run.current?.abort(); }, [load]);

  const ready = s.k === "ready";
  useEffect(() => {
    if (!ready) return;
    fetch("/examples/samples.json").then((r) => (r.ok ? r.json() : [])).then((x) => setSamples(Array.isArray(x) ? x : [])).catch(() => setSamples([]));
  }, [ready]);

  const pick = async (name: string) => {
    run.current?.abort();
    setFailed(null);
    if (name === STORED) { setGoing(null); void load(); return; }
    const c = new AbortController();
    run.current = c;
    setGoing(name);
    try {
      const a = await getSampleAnalysis(name, { signal: c.signal });
      if (!c.signal.aborted) setS({ k: "ready", a, name });
    } catch {
      if (!c.signal.aborted) setFailed(name);
    } finally {
      if (run.current === c) setGoing(null);
    }
  };

  const who = useRef<HTMLUListElement>(null);
  useEffect(() => {   // on a phone the names are one long row: keep the chosen one in view
    const ul = who.current, on = ul?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (ul && on) ul.scrollLeft = on.offsetLeft - 20;
  }, [s, samples]);

  const see = useMemo(() => (s.k === "ready" ? buildSee(s.a) : null), [s]);
  const title = <h1 className="display-xl">{t("see.page.title")}</h1>;
  const label = (n: string) => cap(samples.find((x) => x.name === n)?.description ?? "normal ECG");
  const current = s.k === "ready" ? s.name : STORED;

  return (
    <div>
      {s.k === "ready" && see?.ok ? (
        <Theatre key={s.name} see={see} name={label(current)} bpm={s.a.measurements.ok ? s.a.measurements.heart_rate_bpm ?? see.rhythm.rateBpm : see.rhythm.rateBpm} title={title}
          chooser={samples.length > 1 && (
            <>
              <p>Whose heart</p>
              <ul ref={who}>
                {samples.map((x) => (
                  <li key={x.name}><button type="button" aria-pressed={current === x.name && !going} disabled={going === x.name} onClick={() => void pick(x.name)}>{going === x.name ? `Reading ${x.description}` : cap(x.description)}</button></li>
                ))}
                <li><Link href="/learn/2avb#missing">A beat that goes missing <ArrowRight size={15} aria-hidden /></Link></li>
              </ul>
              {failed && <p role="alert">The reading service isn&rsquo;t answering, so only the normal ECG can play right now.</p>}
            </>
          )}>
          <p className="lede">A real recording, and a drawn heart that beats exactly when that person&rsquo;s did.</p>
        </Theatre>
      ) : (
        <section className="stage night night-under bleed stage-wait">
          {title}
          {s.k === "error" ? (
            <div role="alert">
              <p className="lede">{t("see.page.error")}</p>
              <button type="button" className="btn-secondary mt-5" onClick={() => void load()}>{t("see.page.retry")}</button>
            </div>
          ) : <p className="lede" role="status">{t("see.page.loading")}</p>}
        </section>
      )}

      <ul className="three">
        <li>{t("see.page.heart")}</li>
        <li>{t("see.page.loop")}</li>
        <li>{t("see.page.hear")}</li>
      </ul>

      {s.k === "ready" && <SeeYourHeart analysis={s.a} showTitle={false} />}

      <div className="see-own">
        <p className="display-l">Now see yours.</p>
        <Link href="/read" className="btn-primary">{t("see.page.readOwn")}</Link>
      </div>
    </div>
  );
}

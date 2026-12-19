"use client";
/** A strip with nothing on it yet: blank paper, the pen resting at today, and the ways to bring a first heartbeat.
 *  Pointing at "Open a demo" lets the pen try one real beat, so it is clear what will sit here. */
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { loadStrips, type Strip } from "@/components/reading/PaperTrace";
import { useT } from "@/lib/i18n/useT";
import { Beat } from "./Beat";
import { cutTrace } from "./beats";

const DEMO = { name: "ptbxl00057_norm", title: "Normal ECG" };

export function EmptyStrip({ title, body, kick, watchHref, onBackup, children }: {
  title: string; body: string; kick: string; watchHref: string; onBackup: () => void; /** under the ways in: a problem with a file, a hidden input */ children?: React.ReactNode;
}) {
  const t = useT(), [demo, setDemo] = useState<Strip | null>(null), [try_, setTry] = useState(false);
  useEffect(() => { let alive = true; loadStrips().then((all) => { if (alive) setDemo(all[DEMO.name] ?? null); }).catch(() => { /* the paper stays blank */ }); return () => { alive = false; }; }, []);
  // once, unasked, it shows what it is waiting for
  useEffect(() => { if (!demo) return; const a = window.setTimeout(() => setTry(true), 1500), b = window.setTimeout(() => setTry(false), 5200); return () => { clearTimeout(a); clearTimeout(b); }; }, [demo]);
  const trace = useMemo(() => demo && cutTrace({ display: { fs: demo.fs, units: "uV", leads: [demo.lead], signal: demo.uv.map((v) => [v]) } }, 2.05), [demo]);
  const point = { onPointerEnter: () => setTry(true), onPointerLeave: () => setTry(false), onFocus: () => setTry(true), onBlur: () => setTry(false) };
  return (
    <section className="kp-strip kp-blank" aria-labelledby="keep-empty">
      <div className="kp-blank-paper">
        <div className="kp-blank-say">
          <p className="kick">{kick}</p>
          <h2 id="keep-empty" className="display-l">{title}</h2>
          <p className="lede">{body}</p>
          <Link href="/read" className="btn-primary">{t("keep.empty.cta")} <ArrowRight size={15} aria-hidden /></Link>
        </div>
        <div className="kp-rest" data-try={try_ || undefined} aria-hidden>
          {trace && <div className="kp-rest-beat" style={{ ["--room" as string]: trace.widthMm }}><Beat trace={trace} on={try_} /><p>{t("keep.strip.demo", { title: DEMO.title })}</p></div>}
          <i className="kp-pen" />
        </div>
      </div>
      <ul className="kp-ways">
        <li {...point}><Link href={`/read?demo=${DEMO.name}`} className="kp-act">{t("keep.empty.demo")}</Link><p>{t("keep.empty.demoLine")}</p></li>
        <li><Link href={watchHref} className="kp-act">{t("keep.empty.watch")}</Link><p>{t("keep.empty.watchLine")}</p></li>
        <li><button type="button" className="kp-act" onClick={onBackup}>{t("keep.empty.backup")}</button><p>{t("keep.empty.backupLine")}</p>{children}</li>
      </ul>
    </section>
  );
}

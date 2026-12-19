"use client";
/** Where the guide leads: bend a beat yourself, or a day of habits. Each is drawn as what it is. */
import Link from "next/link";
import { useT } from "@/lib/i18n/useT";
import type { Beat } from "./beats";

const W = 560, H = 210, BASE = 150, MM = 13;

export function WaysOn({ beat }: { beat: Beat | undefined }) {
  const t = useT();
  const at = (i: number) => [40 + (i / 100) * 25 * MM * 1.45, BASE - ((beat?.uv[i] ?? 0) / 1000) * 10 * MM] as const;
  const from = beat ? beat.r - 36 : 0, n = 96, pts = beat ? Array.from({ length: n }, (_, k) => { const [, y] = at(from + k); return [at(k)[0], y] as const; }) : [];
  const peak = (a: number, b: number) => pts.slice(a, b).reduce((m, p) => (p[1] < m[1] ? p : m), [0, Infinity] as readonly [number, number]);
  const grips = pts.length ? [peak(12, 28), peak(32, 40), peak(52, 80)] : [];   // the tops of P, R and T
  return (
    <section className="lx-on">
      <div className="lx-way">
        <svg viewBox={`0 0 ${W} ${H}`} aria-hidden className="lx-bend">
          <path d={pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("")} />
          {grips.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="9" style={{ ["--i" as string]: i }} />)}
        </svg>
        <h2 className="display-m">{t("learn.index.playTitle")}</h2>
        <p>{t("play.learnLinkBody")}</p>
        <Link href="/learn/playground" className="pen-link">{t("play.learnLink")}</Link>
      </div>
      <div className="lx-way">
        <svg viewBox={`0 0 ${W} ${H}`} aria-hidden className="lx-day">
          <path className="lx-arc" d={`M30 ${BASE} A 250 138 0 0 1 530 ${BASE}`} pathLength={1} />
          <path d={`M0 ${BASE}H${W}`} />
          {Array.from({ length: 8 }, (_, i) => <path key={i} d={`M${65 + i * 61.4} ${BASE - 9}v18`} />)}
          <circle r="11" />
        </svg>
        <h2 className="display-m">{t("learn.index.habitsTitle")}</h2>
        <p>{t("learn.index.habitsBody")}</p>
        <Link href="/learn/habits" className="pen-link">{t("learn.index.habitsLink")}</Link>
      </div>
    </section>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { translate, type Key } from "@/lib/i18n";
import { parsePrefs } from "@/lib/prefs/prefs";

export const metadata: Metadata = { title: "What CardioSense won't do | CardioSense" };

// Numbers come from the results: ml/FINDINGS.md (15 Dec 2026, Chongqing ACS) and PTB-XL's metadata (ages).
export const LIMIT_FACTS = { stemi: "0.85", nstemi: "0.62", kids: "133", total: "21,799" } as const;
const ITEMS = ["alarm", "diagnosis", "treatment", "keeping", "children", "paced", "population", "photos"] as const;

export default function LimitsPage() {
  const jar = cookies();
  const { lang } = parsePrefs((n) => jar.get(n)?.value);
  const t = (k: string, s?: Record<string, string>) => translate(lang, k as Key, s);
  return (
    <div className="mx-auto max-w-3xl py-6">
      <h1 className="display-l text-ink">{t("limits.title")}</h1>
      <p className="mt-3 text-lg text-ink-2">{t("limits.intro")}</p>
      <ol className="mt-10 space-y-4">
        {ITEMS.map((id, i) => (
          <li key={id} id={id} className="panel p-5">
            <div className="flex items-baseline gap-3">
              <span className="font-mono text-sm text-ink-3">{String(i + 1).padStart(2, "0")}</span>
              <div className="min-w-0">
                <h2 className="font-display text-lg font-semibold text-ink">{t(`limits.items.${id}.title`)}</h2>
                <p className="mt-1 text-ink-2">{t(`limits.items.${id}.body`)}</p>
                <p className="mt-3 text-sm text-ink-3">
                  <span className="label-mono mr-2">{t("limits.why")}</span>
                  {t(`limits.items.${id}.why`, LIMIT_FACTS)}
                </p>
              </div>
            </div>
          </li>
        ))}
      </ol>
      <p className="mt-8"><Link href="/evidence" className="btn-secondary">{t("limits.evidence")}</Link></p>
    </div>
  );
}

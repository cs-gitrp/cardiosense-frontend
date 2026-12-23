import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { translate, type Key } from "@/lib/i18n";
import { parsePrefs } from "@/lib/prefs/prefs";
import { LIMIT_FACTS } from "./facts";
import { Stop } from "./Stop";
import { WasClear } from "@/components/system/WasClear";
import "./limits.css";

export const metadata: Metadata = { title: "What CardioSense won't do | CardioSense" };

const ITEMS = ["alarm", "diagnosis", "treatment", "keeping", "children", "paced", "population", "photos"] as const;

export default function LimitsPage() {
  const jar = cookies();
  const { lang } = parsePrefs((n) => jar.get(n)?.value);
  const t = (k: string, s?: Record<string, string>) => translate(lang, k as Key, s);
  return (
    <div>
      <header className="lims-head">
        <h1 className="display-xl">{t("limits.title")}</h1>
        <p className="lede">{t("limits.intro")}</p>
      </header>
      <ol className="lims">
        {ITEMS.map((id) => (
          <Stop key={id} id={id}>
            <h2 className="display-l">{t(`limits.items.${id}.title`)}</h2>
            <p className="lim-body">{t(`limits.items.${id}.body`)}</p>
            <p className="lim-why"><b>{t("limits.why")}</b> {t(`limits.items.${id}.why`, LIMIT_FACTS)}</p>
          </Stop>
        ))}
      </ol>
      <p className="lims-on">
        <Link href="/evidence" className="btn-primary">{t("limits.evidence")}</Link>
        <Link href="/lab/break-it" className="btn-secondary">{t("breakit.title")}</Link>
      </p>
      <WasClear page="/limits" />
    </div>
  );
}

import Link from "next/link";
import { Mark } from "@/components/brand/Mark";
import { translate } from "@/lib/i18n";
import type { Lang } from "@/lib/prefs/prefs";
import { NAV_LINKS } from "./links";

const REPO = "https://github.com/cs-gitrp/cardiosense-backend";

export default function Footer({ lang }: { lang: Lang }) {
  const t = (k: Parameters<typeof translate>[1]) => translate(lang, k);
  return (
    <footer className="relative z-10 mt-24 border-t border-line bg-surface">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-[2fr_1fr_1fr] lg:px-8">
        <div className="space-y-3">
          <p className="flex items-center gap-2.5 font-display text-base font-semibold text-ink"><Mark size={24} /> CardioSense</p>
          <p className="font-serif text-xl italic text-ink-2">{t("shell.tagline")}</p>
          <p className="max-w-md text-sm text-ink-3">{t("shell.disclaimer")}</p>
        </div>
        <div>
          <h2 className="label-mono">{t("footer.use")}</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {NAV_LINKS.map((l) => (
              <li key={l.href}><Link href={l.href} className="text-ink-2 hover:text-heart">{t(l.key)}</Link></li>
            ))}
          </ul>
        </div>
        <div>
          <h2 className="label-mono">{t("footer.open")}</h2>
          <ul className="mt-3 space-y-2 text-sm">
            <li><Link href="/limits" className="text-ink-2 hover:text-heart">{t("footer.limits")}</Link></li>
            <li><Link href="/see/map" className="text-ink-2 hover:text-heart">{t("hood.nav.map")}</Link></li>
            <li><Link href="/research" className="text-ink-2 hover:text-heart">{t("hood.nav.research")}</Link></li>
            <li><Link href="/data" className="text-ink-2 hover:text-heart">{t("hood.nav.data")}</Link></li>
            <li><a href={REPO} target="_blank" rel="noopener noreferrer" className="text-ink-2 hover:text-heart">{t("footer.backend")}</a></li>
            <li><a href="https://github.com/cs-gitrp/cardiosense-frontend" target="_blank" rel="noopener noreferrer" className="text-ink-2 hover:text-heart">{t("footer.website")}</a></li>
          </ul>
        </div>
      </div>
    </footer>
  );
}

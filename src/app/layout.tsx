import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import "./globals.css";
import Nav from "@/components/layout/Nav";
import Footer from "@/components/layout/Footer";
import SiteShell from "@/components/layout/SiteShell";
import { fontVars, homeFontVars } from "./fonts";
import { PrefsProvider } from "@/lib/prefs/PrefsProvider";
import { parsePrefs, THEME_SCRIPT } from "@/lib/prefs/prefs";
import { translate } from "@/lib/i18n";

export const metadata: Metadata = {
  title: "CardioSense: a study lab for your heart",
  description:
    "Bring any ECG: a file, a photo of the printout, or a watch recording. See what it shows in plain words, what it honestly can't tell, and why. A research demonstration, not a medical device.",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5f6f8" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0f15" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const jar = cookies();
  const prefs = parsePrefs((n) => jar.get(n)?.value);
  const fixed = prefs.theme === "system" ? undefined : prefs.theme;
  return (
    <html
      lang={prefs.lang === "hinglish" ? "hi-Latn" : "en"}
      className={`${fontVars} ${homeFontVars}`}
      data-theme-pref={prefs.theme}
      data-theme={fixed}
      data-lens={prefs.lens}
      suppressHydrationWarning
    >
      <head>
        {/* resolves "match my device" before the first paint, so the theme never flashes */}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="flex min-h-screen flex-col">
        <PrefsProvider initial={prefs}>
          <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-[10px] focus:bg-ink focus:px-4 focus:py-2 focus:text-[var(--bg)]">
            {translate(prefs.lang, "shell.skip")}
          </a>
          <SiteShell nav={<Nav />} footer={<Footer lang={prefs.lang} />}>
            {children}
          </SiteShell>
        </PrefsProvider>
      </body>
    </html>
  );
}

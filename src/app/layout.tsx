import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import "./globals.css";
import "@/components/layout/shell.css";
import Nav from "@/components/layout/Nav";
import Footer from "@/components/layout/Footer";
import { Offline } from "@/components/system/Offline";
import { PulseCursor } from "@/components/system/PulseCursor";
import { Companion } from "@/components/guide/Companion";
import SiteShell from "@/components/layout/SiteShell";
import { fontVars } from "./fonts";
import { PrefsProvider } from "@/lib/prefs/PrefsProvider";
import { parsePrefs, THEME_SCRIPT } from "@/lib/prefs/prefs";

export const metadata: Metadata = {
  title: "CardioSense: a study lab for your heart",
  description:
    "Bring any ECG: a file, a photo of the printout, or a watch recording. See what it shows in plain words, what it honestly can’t tell, and why. For learning and for talking to your doctor; not a medical device.",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f7ede8" },
    { media: "(prefers-color-scheme: dark)", color: "#170f0e" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const jar = cookies();
  const prefs = parsePrefs((n) => jar.get(n)?.value);
  const fixed = prefs.theme === "system" ? undefined : prefs.theme;
  return (
    <html
      lang="en"
      className={fontVars}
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
          <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-full focus:bg-ink focus:px-4 focus:py-2 focus:text-[var(--bg)]">
            Skip to the page
          </a>
          <SiteShell nav={<Nav />} footer={<Footer />}>
            {children}
          </SiteShell>
          <Companion />
          <Offline />
          <PulseCursor />
        </PrefsProvider>
      </body>
    </html>
  );
}

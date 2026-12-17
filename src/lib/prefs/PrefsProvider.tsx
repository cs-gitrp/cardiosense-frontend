"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { COOKIE, cookieString, type Lang, type Lens, type Prefs, type Theme, lensFromQuery } from "./prefs";

type Ctx = Prefs & {
  resolvedTheme: "light" | "dark";
  setTheme: (t: Theme) => void;
  setLens: (l: Lens) => void;
  setLang: (l: Lang) => void;
};
const PrefsContext = createContext<Ctx | null>(null);

function systemDark() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches;
}

export function PrefsProvider({ initial, children }: { initial: Prefs; children: React.ReactNode }) {
  const [prefs, setPrefs] = useState<Prefs>(initial);
  const [sysDark, setSysDark] = useState(false);

  // a lens in the address wins for this visit (shared doctor links open in the Clinician lens)
  useEffect(() => {
    const q = lensFromQuery(new URLSearchParams(window.location.search).get("lens"));
    if (q && q !== prefs.lens) setPrefs((p) => ({ ...p, lens: q }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    setSysDark(mq.matches);
    const on = (e: MediaQueryListEvent) => setSysDark(e.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  const resolvedTheme: "light" | "dark" = prefs.theme === "system" ? (sysDark || systemDark() ? "dark" : "light") : prefs.theme;

  useEffect(() => {
    const d = document.documentElement;
    d.setAttribute("data-theme-pref", prefs.theme);
    d.setAttribute("data-theme", resolvedTheme);
    d.setAttribute("data-lens", prefs.lens);
    d.setAttribute("lang", prefs.lang === "hinglish" ? "hi-Latn" : "en");
  }, [prefs, resolvedTheme]);

  const save = useCallback((key: keyof Prefs, value: string) => {
    document.cookie = cookieString(COOKIE[key], value);
    setPrefs((p) => ({ ...p, [key]: value }));
  }, []);

  const value = useMemo<Ctx>(
    () => ({
      ...prefs,
      resolvedTheme,
      setTheme: (t) => save("theme", t),
      setLens: (l) => save("lens", l),
      setLang: (l) => save("lang", l),
    }),
    [prefs, resolvedTheme, save],
  );
  return <PrefsContext.Provider value={value}>{children}</PrefsContext.Provider>;
}

export function usePrefs(): Ctx {
  const c = useContext(PrefsContext);
  if (!c) throw new Error("usePrefs needs PrefsProvider");
  return c;
}

/** For components that render outside the provider in tests. */
export function usePrefsOptional(): Ctx | null {
  return useContext(PrefsContext);
}

/** Per-device preferences: theme, lens and language. Kept in cookies so the server renders the right version
 * first (no flash), and changeable anywhere through PrefsProvider. Shared by server and client code. */
export const THEMES = ["system", "light", "dark"] as const;
export const LENSES = ["me", "learner", "clinician"] as const;
export const LANGS = ["en", "hinglish"] as const;

export type Theme = (typeof THEMES)[number];
export type Lens = (typeof LENSES)[number];
export type Lang = (typeof LANGS)[number];
export type Prefs = { theme: Theme; lens: Lens; lang: Lang };

export const DEFAULT_PREFS: Prefs = { theme: "system", lens: "me", lang: "en" };
export const COOKIE = { theme: "cs-theme", lens: "cs-lens", lang: "cs-lang" } as const;
const YEAR = 60 * 60 * 24 * 365;

function pick<T extends readonly string[]>(list: T, v: string | null | undefined, fallback: T[number]): T[number] {
  return v && (list as readonly string[]).includes(v) ? (v as T[number]) : fallback;
}

export function parsePrefs(get: (name: string) => string | undefined): Prefs {
  return {
    theme: pick(THEMES, get(COOKIE.theme), DEFAULT_PREFS.theme),
    lens: pick(LENSES, get(COOKIE.lens), DEFAULT_PREFS.lens),
    lang: "en",   // the website is English only (Chandan, 18 Dec 2026); CardioBot answers in the language you write in
  };
}

/** A lens asked for in the address (?lens=clinician), which wins over the stored one for that page. */
export function lensFromQuery(v: string | null): Lens | null {
  return v && (LENSES as readonly string[]).includes(v) ? (v as Lens) : null;
}

export function cookieString(name: string, value: string): string {
  return `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${YEAR}; SameSite=Lax`;
}

/** Runs before first paint: resolves "system" to light or dark so the page never flashes the wrong theme. */
export const THEME_SCRIPT = `(function(){try{var d=document.documentElement,t=d.getAttribute('data-theme-pref');
if(t!=='light'&&t!=='dark'){t=window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}
d.setAttribute('data-theme',t)}catch(e){}})()`;

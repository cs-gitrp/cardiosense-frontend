"use client";
import { usePrefsOptional } from "./PrefsProvider";
import type { Lang, Lens } from "./prefs";

/** The current lens and language; outside the provider (tests, isolated renders) the defaults: Me, English. */
export function useLens(): Lens {
  return usePrefsOptional()?.lens ?? "me";
}
export function useLang(): Lang {
  return usePrefsOptional()?.lang ?? "en";
}

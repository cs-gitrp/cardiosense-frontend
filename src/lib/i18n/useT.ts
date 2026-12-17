"use client";
import { usePrefsOptional } from "../prefs/PrefsProvider";
import { translate, type Key } from "./index";

export function useT() {
  const prefs = usePrefsOptional();
  const lang = prefs?.lang ?? "en";
  return (key: Key, slots?: Record<string, string | number>) => translate(lang, key, slots);
}

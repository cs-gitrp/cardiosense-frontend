import type { Lang } from "../prefs/prefs";
import { en, type Messages } from "./en";
import { hinglish } from "./hinglish";

const ALL: Record<Lang, Messages> = { en, hinglish };

type Leaves<T, P extends string = ""> = {
  [K in keyof T & string]: T[K] extends string ? `${P}${K}` : Leaves<T[K], `${P}${K}.`>;
}[keyof T & string];
export type Key = Leaves<Messages>;

/** Look up a message and fill its locked slots. Slot values are inserted as given, never translated. */
export function translate(lang: Lang, key: Key, slots: Record<string, string | number> = {}): string {
  let node: unknown = ALL[lang];
  for (const part of key.split(".")) node = (node as Record<string, unknown>)?.[part];
  if (typeof node !== "string") {
    node = key.split(".").reduce<unknown>((n, p) => (n as Record<string, unknown>)?.[p], en);
  }
  if (typeof node !== "string") return key;  // a missing word shows its key (and tests catch it), never "undefined"
  return String(node).replace(/\{(\w+)\}/g, (m, name) => (name in slots ? String(slots[name]) : m));
}

export { en, hinglish };
export type { Messages };

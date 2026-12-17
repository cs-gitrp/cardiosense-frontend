"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { announceKeepChange, getKeepStore, onKeepChange } from "@/lib/keep/client";
import type { KeepStore } from "@/lib/keep/store";
import type { Profile } from "@/lib/keep/types";
import { useT } from "@/lib/i18n/useT";

export type Loaded<T> = { state: "loading" } | { state: "ready"; data: T; persistent: boolean } | { state: "error"; error: unknown };

/** Reads from the store, and reads again whenever anything in it changes (this tab or another). */
export function useKeepQuery<T>(read: (s: KeepStore) => Promise<T>, deps: unknown[]): Loaded<T> & { reload: () => void } {
  const [v, setV] = useState<Loaded<T>>({ state: "loading" });
  const fn = useRef(read);
  fn.current = read;
  const seq = useRef(0);
  const load = useCallback(() => {
    const n = ++seq.current;
    getKeepStore()
      .then(async (s) => {
        const data = await fn.current(s);
        if (n === seq.current) setV({ state: "ready", data, persistent: s.persistent });
      })
      .catch((error) => { if (n === seq.current) setV({ state: "error", error }); });
  }, []);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load(); return onKeepChange(load); }, deps);
  return { ...v, reload: load };
}

/** Runs a change and tells every list to read again. */
export async function mutate<T>(fn: (s: KeepStore) => Promise<T>): Promise<T> {
  const s = await getKeepStore();
  try {
    return await fn(s);
  } finally {
    announceKeepChange();
  }
}

/** A profile's name in the reader's language: the untouched default reads "Me" / "Main". */
export function useProfileName() {
  const t = useT();
  return (p: Pick<Profile, "name" | "self"> | null | undefined) => (!p ? "" : p.self && p.name === "Me" ? t("keep.self") : p.name);
}

/** "17 Dec 2026" in both languages (Hinglish readers use the same English month names). */
export function formatDay(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = /^\d{4}-\d{2}-\d{2}$/.test(iso) ? new Date(`${iso}T12:00:00`) : new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

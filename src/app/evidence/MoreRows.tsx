"use client";
import { useState } from "react";

/** A long table opens with its first rows; the rest is one press away. */
export function useMore<T>(all: T[], first: number) {
  const [open, setOpen] = useState(false);
  return { rows: open || all.length <= first + 3 ? all : all.slice(0, first), total: all.length, open, long: all.length > first + 3, toggle: () => setOpen((o) => !o) };
}
export function MoreRows({ more, what }: { more: { total: number; open: boolean; long: boolean; toggle: () => void }; what: string }) {
  if (!more.long) return null;
  return <button type="button" className="ev-all" aria-expanded={more.open} onClick={more.toggle}><i aria-hidden />{more.open ? "Show fewer" : `Show all ${more.total} ${what}`}</button>;
}

"use client";
import { useEffect, useState } from "react";
import type { EcgData } from "@/components/ecg";

export type Load = { k: "loading" } | { k: "ok"; data: EcgData } | { k: "error" };

/** One recording from public/atlas. Raise `attempt` to try again. */
export function useEcg(path: string | undefined, attempt: number): Load {
  const [state, setState] = useState<Load>({ k: "loading" });
  useEffect(() => {
    if (!path) return;
    const ctrl = new AbortController();
    setState({ k: "loading" });
    fetch(path, { signal: ctrl.signal })
      .then((r) => {
        if (!r.ok) throw new Error(String(r.status));
        return r.json();
      })
      .then((doc: { ecg: EcgData }) => setState({ k: "ok", data: doc.ecg }))
      .catch(() => {
        if (!ctrl.signal.aborted) setState({ k: "error" });
      });
    return () => ctrl.abort();
  }, [path, attempt]);
  return state;
}

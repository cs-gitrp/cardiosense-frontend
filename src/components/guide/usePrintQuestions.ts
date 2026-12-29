"use client";
import { useEffect, useState } from "react";
import type { Analysis } from "@/lib/cardiosense/types";
import { guideAppointment } from "@/lib/guide/client";
import { askInOrder, loadQuestions } from "@/lib/guide/questions";
import { useLens } from "@/lib/prefs/useLens";

export type PrintQuestions = { state: "loading" } | { state: "ready"; questions: string[]; own: boolean } | { state: "failed" };

/** The questions for the doctor's page: the person's own (kept with the saved reading), else the suggested ones in
 * English, the doctor page's language. */
export function usePrintQuestions(readingId: string | null, analysis: Analysis | null): PrintQuestions {
  const lens = useLens();
  const [q, setQ] = useState<PrintQuestions>({ state: "loading" });
  useEffect(() => {
    if (!readingId || !analysis) return;
    const kept = loadQuestions(readingId);
    if (kept) {
      setQ({ state: "ready", questions: kept.questions, own: true });
      return;
    }
    const c = new AbortController();
    setQ({ state: "loading" });
    guideAppointment({ kind: "reading", analysis }, lens, "en", { signal: c.signal })
      .then((r) => !c.signal.aborted && setQ({ state: "ready", questions: askInOrder(r, analysis).all, own: false }))
      .catch(() => !c.signal.aborted && setQ({ state: "failed" }));
    return () => c.abort();
  }, [readingId, analysis, lens]);
  return q;
}

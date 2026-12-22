"use client";
/** The camera coach on its own, and exactly what it hands over: for building and checking, not linked from the site. */
import { useCallback, useMemo, useState } from "react";
import { CameraCoach, type CoachReport } from "@/components/coach";
import { photoBytesLabel } from "@/lib/cardiosense/photo";
import { mainChecker } from "@/lib/coach/engine";
import { realDeps } from "@/components/coach/useCoach";

export default function CoachBench() {
  const [lens, setLens] = useState<"me" | "clinician">("me");
  const [open, setOpen] = useState(true);
  // ?engine=main runs the checks on the page's own thread: how the browser check measures a slowed-down CPU (the
  // browser's CPU slow-down does not reach workers)
  const deps = useMemo(() => (typeof window !== "undefined" && new URLSearchParams(window.location.search).get("engine") === "main" ? { ...realDeps, checker: mainChecker } : realDeps), []);
  const [got, setGot] = useState<{ name: string; size: number; type: string; report: CoachReport } | null>(null);
  const onPhoto = useCallback((f: File, report: CoachReport) => { setGot({ name: f.name, size: f.size, type: f.type, report }); setOpen(false); }, []);
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8">
      <h1 className="display-m text-ink">Camera coach workbench</h1>
      <p className="mt-2 text-sm text-ink-2">The camera guide by itself. Nothing is sent from this page: the photo it would hand to the reader is described below.</p>
      <div className="my-4 flex flex-wrap items-center gap-4">
        <label className="flex items-center gap-2 text-sm text-ink-2"><input type="checkbox" checked={lens === "clinician"} onChange={(e) => setLens(e.target.checked ? "clinician" : "me")} /> Clinician view</label>
        {!open && <button type="button" className="btn-secondary" onClick={() => setOpen(true)}>Open the camera coach</button>}
      </div>
      {open && <CameraCoach onPhoto={onPhoto} onClose={() => setOpen(false)} lens={lens} deps={deps} />}
      {got && (
        <section className="panel mt-6 p-4" aria-label="What was handed over" data-testid="bench-got">
          <h2 className="font-semibold text-ink">{got.name}</h2>
          <p className="text-sm text-ink-2">{photoBytesLabel(got.size)}, {got.type || "unknown type"}</p>
          <pre className="mt-3 max-h-96 overflow-auto rounded bg-surface-2 p-3 text-xs text-ink" tabIndex={0}>{JSON.stringify(got.report, null, 1)}</pre>
        </section>
      )}
    </div>
  );
}

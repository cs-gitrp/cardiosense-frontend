"use client";
/** WORKBENCH (see page.tsx). The `twin` blocks in src/components/twin/fixtures/states.json are real answers of
 * GET /v1/samples/{name}/analyze; only "lead not read" is a real answer with one lead emptied by hand. */
import { useState } from "react";
import { NormalTwin, twinOf, type Twin } from "@/components/twin";
import states from "@/components/twin/fixtures/states.json";
import type { Analysis } from "@/lib/cardiosense/types";
import { LENSES, type Lens } from "@/lib/prefs/prefs";

const real = Object.entries(states as unknown as Record<string, { label: string; twin: Twin }>);

export default function TwinWorkbench() {
  const [state, setState] = useState(real[0][0]);
  const [lens, setLens] = useState<Lens>("me");
  const [still, setStill] = useState(false);
  const found = real.find(([k]) => k === state)?.[1];
  const twin = found ? twinOf({ twin: found.twin } as unknown as Analysis) : state === "null" ? null : undefined;
  return (
    <div className="space-y-5">
      <h1 className="display-m text-ink">Normal twin: every state</h1>
      <p className="text-sm text-ink-2">A workbench for building the component, with stored answers from the API. Not part of the product.</p>
      <div className="flex flex-wrap items-end gap-3 text-sm">
        <label className="w-full max-w-xs space-y-1">
          <span className="block">State</span>
          <select className="field" value={state} onChange={(e) => setState(e.target.value)}>
            {real.map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            <option value="loading">Loading</option>
            <option value="undefined">Saved reading from before the twin</option>
            <option value="null">This server has no library</option>
          </select>
        </label>
        <label className="space-y-1">
          <span className="block">Lens</span>
          <select className="field" value={lens} onChange={(e) => setLens(e.target.value as Lens)}>
            {LENSES.map((l) => <option key={l} value={l}>{l}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2 py-2.5">
          <input type="checkbox" checked={still} onChange={(e) => setStill(e.target.checked)} /> Reduced motion
        </label>
      </div>
      <NormalTwin key={state} twin={twin} loading={state === "loading"} lens={lens} reducedMotion={still || undefined} />
    </div>
  );
}

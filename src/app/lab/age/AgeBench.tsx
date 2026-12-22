"use client";
import { useState } from "react";
import type { Analysis } from "@/lib/cardiosense/types";
import { HeartAge } from "@/components/age/HeartAge";
import { HeartAgeEvidence } from "@/components/age/HeartAgeEvidence";
import examples from "@/components/age/examples.json";

const NAMES = Object.keys(examples) as (keyof typeof examples)[];

export function AgeBench() {
  const [name, setName] = useState(NAMES[0]);
  const age = name.includes("age 80") ? 80 : null;
  const analysis = { patient: { age, sex: null }, heart_age: examples[name] } as unknown as Analysis;
  return (
    <div className="space-y-10">
      <h1 className="display-l text-ink">Heart age workbench</h1>
      <label className="block max-w-sm space-y-1 text-sm font-medium text-ink">
        <span>Real answer to show</span>
        <select className="field" value={name} onChange={(e) => setName(e.target.value as typeof name)}>
          {NAMES.map((n) => <option key={n}>{n}</option>)}
        </select>
      </label>
      <HeartAge key={name} analysis={analysis} />
      <HeartAgeEvidence />
    </div>
  );
}

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import example from "../../../public/examples/ptbxl00057_norm.json";
import { groupCalls, pct } from "@/lib/cardiosense/reading";
import type { Analysis } from "@/lib/cardiosense/types";

// A real reading, stored from the API (the saved example the reader also falls back to): never a mock-up.
const reading = example as unknown as Analysis;
const calls = groupCalls(reading.diagnosis.statements);

const ABILITIES = [
  {
    title: "Reads the files ECG machines write",
    body: "Hospital files (GE MUSE, Philips, HL7 aECG, DICOM), WFDB, CSV, EDF, JSON, NumPy and Apple Watch exports, at any sampling rate. Nothing is guessed silently: every assumption is written on the reading.",
    href: "/read",
    cta: "Upload one",
  },
  {
    title: "Reads paper ECGs, and shows its tracing",
    body: "A PDF, scan or photo of a printout is traced back into a signal, with the traced lines drawn over your picture and the machine's printed statements in plain words. PDFs and clean printouts read well; scans only roughly, and phone photos still poorly: we are improving them.",
    href: "/read",
    cta: "Read a printout",
  },
  {
    title: "Measures, and says how",
    body: "Heart rate, PR, QRS, QT and QTc from wave boundaries found by a model trained for it, within a few milliseconds of the GE 12SL program.",
    href: "/read?demo=ptbxl00218_1avb",
    cta: "See a long PR",
  },
  {
    title: "Refuses what it can't read",
    body: "A quality check runs first. A recording too poor to read, such as a flat line, gets no reading at all, rather than a confident wrong one.",
    href: "/read",
    cta: "Try it",
  },
  {
    title: "Works with leads missing",
    body: "A 3×4 printout, the six limb leads, or a single lead go to a model trained for exactly that, and the reading says how well it did on such recordings.",
    href: "/evidence",
    cta: "See the numbers",
  },
  {
    title: "Copes with a wandering baseline",
    body: "When the baseline drifts, models trained with drift take over. With 2 mV of added drift the light model keeps a macro AUC of 0.908, where it fell to 0.761 before.",
    href: "/read?demo=ptbxl00172_crbbb",
    cta: "See one routed",
  },
  {
    title: "Shows its evidence",
    body: "Every statement's test score, sensitivity and positive predictive value, read live from the models that read your ECG.",
    href: "/evidence",
    cta: "Open the evidence",
  },
];

function CallSample({ tone, title, items, note }: { tone: string; title: string; items: string[]; note: string }) {
  return (
    <div className="rounded-2xl border border-border bg-surface p-4">
      <p className="flex items-center gap-2 font-display font-semibold text-text">
        <span className="h-2.5 w-2.5 rounded-full" style={{ background: tone }} aria-hidden />
        {title}
      </p>
      <ul className="mt-2 space-y-1 text-sm text-text-muted">{items.map((i) => <li key={i}>{i}</li>)}</ul>
      <p className="mt-2 text-xs text-text-subtle">{note}</p>
    </div>
  );
}

export default function Home() {
  const top = (xs: typeof calls.likely, n: number) => xs.slice(0, n).map((s) => `${s.name} · ${pct(s.probability)}`);
  return (
    <div className="space-y-24 pb-6">
      <section className="max-w-4xl pt-6 sm:pt-14">
        <p className="label-mono">A study lab for your heart</p>
        <h1 className="display-xl mt-4 text-ink">
          Understand your heart&apos;s{" "}
          <span className="accent-word">rhythm.</span>
        </h1>
        <p className="mt-6 max-w-2xl text-lg text-ink-2">
          Bring an ECG file, an Apple Watch recording, or the PDF or a photo of a paper printout. See what it shows in
          plain words, what it honestly can&apos;t tell, and why. Read by models trained on 17,000 cardiologist-labelled
          ECGs and tested on hospitals in four countries.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/read" className="btn-primary px-5 py-3 text-base">
            Read an ECG <ArrowRight size={17} aria-hidden />
          </Link>
          <Link href="/read?demo=ptbxl08215_afib" className="btn-secondary px-5 py-3 text-base">Open a demo</Link>
        </div>
        <p className="mt-6 text-sm text-text-subtle">A research demonstration, not a medical device.</p>
      </section>

      <section aria-labelledby="three-h" className="grid gap-8 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:items-center">
        <div>
          <h2 id="three-h" className="font-display text-3xl font-semibold tracking-tight text-text">Three answers, not two</h2>
          <p className="mt-3 text-text-muted">
            Most classifiers say yes or no to everything. CardioSense keeps a third answer for when the evidence isn&apos;t
            there, with the line between them set on ECGs the models never trained on. On test ECGs that leaves about 0.28
            wrong &ldquo;likely&rdquo; calls per ECG.
          </p>
          <Link href="/read?demo=ptbxl00057_norm" className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-accent hover:underline">
            See this reading in full <ArrowRight size={15} aria-hidden />
          </Link>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <CallSample tone="var(--call-likely)" title="Likely" items={top(calls.likely, 3)} note={`${calls.likely.length} of 71`} />
          <CallSample tone="var(--call-unsure)" title="Can't tell" items={top(calls.cantTell, 3)} note={`${calls.cantTell.length} of 71. Mostly rare findings: too few examples to rule them out, even at a low probability.`} />
          <CallSample tone="var(--call-unlikely)" title="Unlikely" items={top(calls.unlikely, 3)} note={`${calls.unlikely.length} of 71`} />
          <p className="text-xs text-text-subtle sm:col-span-3">
            A real reading: a normal ECG from the PTB-XL test set, stored from the live service.
          </p>
        </div>
      </section>

      <section aria-labelledby="does-h">
        <h2 id="does-h" className="font-display text-3xl font-semibold tracking-tight text-text">What it does</h2>
        <ol className="mt-8 grid gap-x-10 gap-y-8 md:grid-cols-2 lg:grid-cols-3">
          {ABILITIES.map((a, i) => (
            <li key={a.title} className="border-t border-border-dark pt-4">
              <span className="font-mono text-xs text-text-subtle">{String(i + 1).padStart(2, "0")}</span>
              <h3 className="mt-1 font-display text-lg font-semibold text-text">{a.title}</h3>
              <p className="mt-2 text-sm text-text-muted">{a.body}</p>
              <Link href={a.href} className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-accent hover:underline">
                {a.cta} <ArrowRight size={14} aria-hidden />
              </Link>
            </li>
          ))}
        </ol>
      </section>

      <section className="rounded-3xl border border-border bg-surface px-6 py-8 sm:px-10">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-text">Also here</h2>
        <div className="mt-6 grid gap-6 md:grid-cols-2">
          <Link href="/lab/clinical" className="group block">
            <p className="font-display font-semibold text-text group-hover:text-accent">Clinical Risk Lab</p>
            <p className="mt-1 text-sm text-text-muted">
              A risk score you can check by hand, and an honest look at how such scores hold up at a hospital they never saw.
            </p>
          </Link>
          <Link href="/lab/viewer" className="group block">
            <p className="font-display font-semibold text-text group-hover:text-accent">The ECG viewer</p>
            <p className="mt-1 text-sm text-text-muted">
              True paper geometry, 25 or 50 mm/s, calipers for measuring by hand, and export to PNG.
            </p>
          </Link>
        </div>
      </section>
    </div>
  );
}

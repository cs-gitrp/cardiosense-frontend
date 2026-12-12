"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { EcgViewer, type Attribution, type EcgData, type EcgLayout, type EcgTheme, type EcgViewerHandle } from "@/components/ecg";
import styles from "./viewer-demo.module.css";

interface SampleFile {
  meta: { synthetic: boolean; description: string; heartRateBpm: number };
  ecg: EcgData;
  attributions: Attribution[];
}

type Scenario = "full" | "missing" | "short" | "long" | "empty";

const SCENARIOS: { id: Scenario; label: string; detail: string }[] = [
  { id: "full", label: "Full record", detail: "10 s, all twelve leads" },
  { id: "missing", label: "Missing leads", detail: "V4 to V6 absent, aVL flat" },
  { id: "short", label: "2 seconds", detail: "Shorter than one 3×4 column" },
  { id: "long", label: "10 minutes", detail: "The sample repeated 60 times" },
  { id: "empty", label: "No samples", detail: "What an empty file looks like" },
];

function buildScenario(sample: SampleFile, scenario: Scenario): { ecg: EcgData; attributions: Attribution[] } {
  const { ecg, attributions } = sample;
  switch (scenario) {
    case "missing": {
      const drop = new Set(["V4", "V5", "V6"].map((n) => ecg.leads.indexOf(n)));
      const flat = ecg.leads.indexOf("aVL");
      return {
        ecg: { ...ecg, signal: ecg.signal.map((row) => row.map((v, j) => (drop.has(j) ? null : j === flat ? 0 : v))) },
        attributions,
      };
    }
    case "short": {
      const n = Math.round(ecg.fs * 2);
      return {
        ecg: { ...ecg, signal: ecg.signal.slice(0, n) },
        attributions: attributions.map((a) => ({ ...a, values: a.values.slice(0, n) })),
      };
    }
    case "long": {
      const reps = 60;
      const signal: (number | null)[][] = new Array(ecg.signal.length * reps);
      for (let r = 0; r < reps; r++) for (let i = 0; i < ecg.signal.length; i++) signal[r * ecg.signal.length + i] = ecg.signal[i];
      return {
        ecg: { ...ecg, signal },
        attributions: attributions.map((a) => {
          const values = new Array<number>(a.values.length * reps);
          for (let r = 0; r < reps; r++) for (let i = 0; i < a.values.length; i++) values[r * a.values.length + i] = a.values[i];
          return { ...a, values };
        }),
      };
    }
    case "empty":
      return { ecg: { ...ecg, signal: [] }, attributions: [] };
    default:
      return { ecg, attributions };
  }
}

function readParams(): { theme?: EcgTheme; scenario?: Scenario; layout?: EcgLayout } {
  if (typeof window === "undefined") return {};
  const q = new URLSearchParams(window.location.search);
  const theme = q.get("theme");
  const scenario = q.get("scenario");
  const layout = q.get("layout");
  return {
    theme: theme === "dark" || theme === "light" ? theme : undefined,
    scenario: SCENARIOS.some((s) => s.id === scenario) ? (scenario as Scenario) : undefined,
    layout: layout === "3x4" || layout === "12x1" || layout === "single" ? layout : undefined,
  };
}

export default function ViewerDemo() {
  const [sample, setSample] = useState<SampleFile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [theme, setTheme] = useState<EcgTheme>("light");
  const [scenario, setScenario] = useState<Scenario>("full");
  const [layout, setLayout] = useState<EcgLayout | undefined>(undefined);
  const [ready, setReady] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportMsg, setExportMsg] = useState("");
  const viewer = useRef<EcgViewerHandle>(null);

  useEffect(() => {
    const p = readParams();
    if (p.theme) setTheme(p.theme);
    if (p.scenario) setScenario(p.scenario);
    if (p.layout) setLayout(p.layout);
    setReady(true);
  }, []);

  useEffect(() => {
    let alive = true;
    fetch("/samples/viewer-demo.json")
      .then((r) => {
        if (!r.ok) throw new Error(`The sample could not be loaded (HTTP ${r.status}).`);
        return r.json() as Promise<SampleFile>;
      })
      .then((json) => alive && setSample(json))
      .catch((e: unknown) => alive && setError(e instanceof Error ? e.message : "The sample could not be loaded."));
    return () => {
      alive = false;
    };
  }, []);

  const current = useMemo(() => (sample ? buildScenario(sample, scenario) : null), [sample, scenario]);

  const download = async () => {
    if (!viewer.current) return;
    setExporting(true);
    setExportMsg("");
    try {
      const blob = await viewer.current.exportPng();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `cardiosense-synthetic-ecg-${scenario}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setExportMsg("PNG saved.");
    } catch (e) {
      setExportMsg(e instanceof Error ? e.message : "Export failed.");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className={styles.page} data-theme={theme}>
      <header className={styles.head}>
        <p className={styles.kicker}>
          <span>Lab</span>
          <span aria-hidden="true">/</span>
          <span>ECG viewer</span>
        </p>
        <h1 className={styles.title}>
          Every millimetre where it <em>belongs.</em>
        </h1>
        <p className={styles.lede}>
          A 12-lead viewer drawn on true paper geometry: 1&nbsp;mm squares, 25&nbsp;mm per second, 10&nbsp;mm per
          millivolt, and a calibration pulse on every row, so intervals and voltages can be read the way they are on a
          printed ECG.
        </p>
        <p className={styles.synthetic} role="note">
          <span className={styles.syntheticDot} aria-hidden="true" />
          Synthetic sample, generated by a script. Not a recording of any person. The amber shading is an illustrative
          highlight, not a model&apos;s output.
        </p>
      </header>

      <div className={styles.controls}>
        <div className={styles.controlGroup}>
          <span className={styles.controlLabel} id="scenario-label">
            Try
          </span>
          <div className={styles.scenarios} role="group" aria-labelledby="scenario-label">
            {SCENARIOS.map((s) => (
              <button
                key={s.id}
                type="button"
                className={styles.scenario}
                aria-pressed={scenario === s.id}
                onClick={() => setScenario(s.id)}
              >
                <span className={styles.scenarioName}>{s.label}</span>
                <span className={styles.scenarioDetail}>{s.detail}</span>
              </button>
            ))}
          </div>
        </div>
        <div className={styles.actions}>
          <div className={styles.themeSwitch} role="group" aria-label="Paper colour">
            <button type="button" aria-pressed={theme === "light"} onClick={() => setTheme("light")}>
              Light paper
            </button>
            <button type="button" aria-pressed={theme === "dark"} onClick={() => setTheme("dark")}>
              Dark paper
            </button>
          </div>
          <button
            type="button"
            className={styles.exportBtn}
            onClick={download}
            disabled={!current || scenario === "empty" || exporting}
          >
            {exporting ? "Exporting…" : "Download PNG"}
          </button>
          <span className={styles.exportMsg} aria-live="polite">
            {exportMsg}
          </span>
        </div>
      </div>

      {error ? (
        <div className={styles.loadError} role="alert">
          <p className={styles.loadErrorTitle}>The demo record did not load</p>
          <p>{error} Reload the page to try again.</p>
        </div>
      ) : !current || !ready ? (
        <div className={styles.loading} role="status">
          <span className={styles.loadingLine} aria-hidden="true" />
          Loading the sample record…
        </div>
      ) : (
        <EcgViewer
          key={`${scenario}-${layout ?? "default"}`}
          ref={viewer}
          data={current.ecg}
          attributions={current.attributions}
          attributionLabel="Illustrative highlight"
          theme={theme}
          title={`Synthetic 12-lead ECG (${SCENARIOS.find((s) => s.id === scenario)?.label.toLowerCase()})`}
          defaultLayout={layout ?? "3x4"}
        />
      )}

      <section className={styles.notes} aria-label="How to use the viewer">
        <div>
          <h2>Read</h2>
          <p>Point at a trace for the time and voltage under the pointer. Each lead keeps its own baseline.</p>
        </div>
        <div>
          <h2>Measure</h2>
          <p>
            Choose Calipers (or press <kbd>M</kbd>, or hold <kbd>Shift</kbd>) and drag between two points: you get the
            interval, the rate it implies and the change in voltage. <kbd>Esc</kbd> clears.
          </p>
        </div>
        <div>
          <h2>Move</h2>
          <p>
            Drag the paper, use <kbd>Ctrl</kbd> + scroll or pinch to zoom, arrow keys to move, <kbd>+</kbd> and{" "}
            <kbd>&minus;</kbd> to zoom, <kbd>0</kbd> to reset.
          </p>
        </div>
      </section>
    </div>
  );
}

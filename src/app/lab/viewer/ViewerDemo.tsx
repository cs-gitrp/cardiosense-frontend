"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { EcgViewer, type EcgData, type EcgLayout, type EcgTheme, type EcgViewerHandle } from "@/components/ecg";
import { Segmented } from "@/components/ui/Segmented";
import { usePrefsOptional } from "@/lib/prefs/PrefsProvider";
import "./viewer.css";

type Scenario = "full" | "missing" | "short" | "long" | "empty";

const SCENARIOS: { id: Scenario; label: string; detail: string }[] = [
  { id: "full", label: "Full record", detail: "10 s, all twelve leads" },
  { id: "missing", label: "Missing leads", detail: "V4 to V6 absent, aVL flat" },
  { id: "short", label: "2 seconds", detail: "Shorter than one 3×4 column" },
  { id: "long", label: "10 minutes", detail: "The same 10 s, repeated 60 times" },
  { id: "empty", label: "No samples", detail: "What an empty file looks like" },
];

/** The same real recording, changed on purpose to show how the viewer copes. */
function buildScenario(ecg: EcgData, scenario: Scenario): EcgData {
  switch (scenario) {
    case "missing": {
      const drop = new Set(["V4", "V5", "V6"].map((n) => ecg.leads.indexOf(n)));
      const flat = ecg.leads.indexOf("aVL");
      return { ...ecg, signal: ecg.signal.map((row) => row.map((v, j) => (drop.has(j) ? null : j === flat ? 0 : v))) };
    }
    case "short":
      return { ...ecg, signal: ecg.signal.slice(0, Math.round(ecg.fs * 2)) };
    case "long": {
      const reps = 60, n = ecg.signal.length, signal: (number | null)[][] = new Array(n * reps);
      for (let r = 0; r < reps; r++) for (let i = 0; i < n; i++) signal[r * n + i] = ecg.signal[i];
      return { ...ecg, signal };
    }
    case "empty":
      return { ...ecg, signal: [] };
    default:
      return ecg;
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
  const [sample, setSample] = useState<EcgData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const site = usePrefsOptional()?.resolvedTheme ?? "light";
  const [paper, setTheme] = useState<EcgTheme | null>(null);
  const theme = paper ?? site;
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
    fetch("/examples/ptbxl00057_norm.json")
      .then((r) => {
        if (!r.ok) throw new Error(`The sample could not be loaded (HTTP ${r.status}).`);
        return r.json() as Promise<{ display: EcgData }>;
      })
      .then((json) => alive && setSample(json.display))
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
      a.download = `cardiosense-ptbxl-57-${scenario}.png`;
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
    <div className="vw">
      <header className="vw-head">
        <h1 className="display-xl">Every millimetre where it belongs.</h1>
        <div>
          <p className="lede">
            True paper geometry: 1&nbsp;mm squares, 25&nbsp;mm per second, 10&nbsp;mm per millivolt, and a calibration pulse
            on every row. Intervals and voltages can be read the way they are on a printed ECG.
          </p>
          <p className="vw-who">The recording is PTB-XL record 57, a normal ECG. The other choices are the same recording, changed on purpose to show how the viewer copes.</p>
        </div>
      </header>

      <div className="vw-try" role="group" aria-label="Recording to show">
        {SCENARIOS.map((s) => (
          <button key={s.id} type="button" aria-pressed={scenario === s.id} onClick={() => setScenario(s.id)}><b>{s.label}</b><span>{s.detail}</span></button>
        ))}
      </div>

      <div className="vw-paper bleed">
        {error ? (
          <div className="vw-wait" role="alert"><p className="display-m">The recording did not load</p><p>{error} Reload the page to try again.</p></div>
        ) : !current || !ready ? (
          <p className="vw-wait display-m" role="status">Opening the recording</p>
        ) : (
          <EcgViewer key={`${scenario}-${layout ?? "default"}`} ref={viewer} data={current} theme={theme}
            title={`PTB-XL record 57 (${SCENARIOS.find((s) => s.id === scenario)?.label.toLowerCase()})`} defaultLayout={layout ?? "3x4"} />
        )}
        <div className="vw-acts">
          {ready && <Segmented<EcgTheme> label="Paper colour" size="sm" value={theme} onChange={setTheme} options={[{ value: "light", label: "Light paper" }, { value: "dark", label: "Dark paper" }]} />}
          <button type="button" className="btn-secondary" onClick={download} disabled={!current || scenario === "empty" || exporting}>{exporting ? "Saving" : "Save as a picture"}</button>
          <span aria-live="polite">{exportMsg}</span>
        </div>
      </div>

      <section className="vw-how" aria-label="How to use the viewer">
        <div>
          <h2 className="display-m">Read</h2>
          <p>Point at a trace for the time and voltage there. Each lead keeps its own baseline.</p>
        </div>
        <div>
          <h2 className="display-m">Measure</h2>
          <p>Choose Calipers (or press <kbd>M</kbd>, or hold <kbd>Shift</kbd>) and drag between two points: you get the interval, the rate it implies and the change in voltage. <kbd>Esc</kbd> clears.</p>
        </div>
        <div>
          <h2 className="display-m">Move</h2>
          <p>Drag the paper. <kbd>Ctrl</kbd> and scroll, or pinch, to zoom. Arrow keys move, <kbd>+</kbd> and <kbd>&minus;</kbd> zoom, <kbd>0</kbd> resets.</p>
        </div>
      </section>
    </div>
  );
}

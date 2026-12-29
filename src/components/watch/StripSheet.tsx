/** One watch strip on paper for a doctor: who, when and on which watch; what the watch said and what CardioSense read;
 *  the whole strip at true scale (25 mm/s, 10 mm/mV) in 10-second rows, each opening with a 1 mV calibration pulse, the extra
 *  beats marked and a 5 cm check bar so a ruler can confirm nothing was scaled; the person's note;
 *  and what one lead cannot show. A4 landscape, the same paper as a reading's sheet (PRINT_CSS). */
import type { StripMeta, WatchStrip } from "@/lib/watch/types";
import type { SymptomNote } from "@/lib/keep/types";
import { whyOf } from "@/lib/watch/reason";
import { BASE, HEIGHT, SPEED, tracePath } from "./WatchTrace";

const ROW_S = 10;
const VENDOR: Record<string, string> = { apple: "Apple Watch", kardia: "Kardia", samsung: "Samsung", withings: "Withings", fitbit: "Fitbit" };
const grey = { color: "#48525f" } as const, fine = { fontSize: "8pt", color: "#48525f" } as const;

/** The 1 mV calibration pulse at the head of each row: 10 mm tall, 200 ms (5 mm) wide, so the scale can be checked on the paper. */
const CAL = 7;
const PULSE = `M0 ${BASE}H1V${BASE - 10}H6V${BASE}H${CAL}`;

function Row({ s, t0, t1 }: { s: WatchStrip; t0: number; t1: number }) {
  const w = (t1 - t0) * SPEED, v = s.display.signal, fs = s.display.fs, W = CAL + w;
  const minor: string[] = [], major: string[] = [];
  for (let x = 0; x <= W + 1e-6; x += 1) (Math.round(x) % 5 === 0 ? major : minor).push(`M${x} 0V${HEIGHT}`);
  for (let y = 1; y <= HEIGHT; y += 1) ((BASE - y) % 5 === 0 ? major : minor).push(`M0 ${y}H${W}`);
  const marks = s.beats.list.filter((b) => b.t >= t0 && b.t < t1 && b.class !== "N");
  return (
    <svg viewBox={`0 0 ${W} ${HEIGHT}`} style={{ width: `${W}mm`, height: `${HEIGHT}mm`, display: "block" }} aria-hidden>
      <rect width={W} height={HEIGHT} fill="#fff" />
      <path d={minor.join("")} stroke="#f3c9c1" strokeWidth={0.1} fill="none" />
      <path d={major.join("")} stroke="#e79a8c" strokeWidth={0.22} fill="none" />
      <path data-cal d={PULSE} stroke="#0e141b" strokeWidth={0.3} fill="none" strokeLinejoin="miter" />
      <g transform={`translate(${CAL} 0)`}>
        <path d={tracePath(v, fs, t0, t1)} stroke="#0e141b" strokeWidth={0.3} fill="none" strokeLinejoin="round" />
        {marks.map((b, i) => <text key={i} x={(b.t - t0) * SPEED} y={4} fontSize={3} fontWeight={700} textAnchor="middle" fill="#b23a1c">{b.class}</text>)}
        <text x={1} y={HEIGHT - 1.2} fontSize={2.6} fill="#636d7b">{t0}–{t1} s</text>
      </g>
    </svg>
  );
}

/** A 5 cm bar with centimetre ticks: if a ruler says otherwise, the printer scaled the page. */
function CheckBar() {
  return (
    <svg data-check viewBox="0 0 50 3" style={{ width: "50mm", height: "3mm", display: "block", flexShrink: 0 }} aria-hidden>
      <path d="M0.15 0V3M10 1.4V3M20 1.4V3M30 1.4V3M40 1.4V3M49.85 0V3M0 2.85H50" stroke="#0e141b" strokeWidth={0.3} fill="none" />
    </svg>
  );
}

export function StripSheet({ meta, strip: s, personName, note }: { meta: StripMeta; strip: WatchStrip; personName: string; note: SymptomNote | null }) {
  const total = Math.min(s.seconds, s.display.signal.length / s.display.fs);
  const rows = Array.from({ length: Math.ceil(total / ROW_S - 1e-6) }, (_, i) => [i * ROW_S, Math.min(total, (i + 1) * ROW_S)] as const);
  const likely = (s.rhythm.statements ?? []).filter((x) => x.call === "likely");
  const c = s.beats.counts, rate = s.rate, why = whyOf(s).main;
  const when = s.recorded ? new Date(s.recorded).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : meta.day;
  return (
    <div className="keep-paper" data-trace>
      <section className="keep-page shadow-2" aria-label="A watch ECG for your doctor">
        <div style={{ display: "flex", justifyContent: "space-between", gap: "6mm", alignItems: "flex-start", marginBottom: "3mm" }}>
          <div style={{ minWidth: 0 }}>
            <p style={{ fontSize: "8pt", letterSpacing: "0.08em", textTransform: "uppercase", color: "#636d7b" }}>A watch ECG for your doctor</p>
            <p style={{ fontSize: "14pt", fontWeight: 600 }}>{personName && <>{personName} · </>}{VENDOR[s.vendor] ?? s.vendor}{s.watch.device ? ` (${s.watch.device})` : ""}</p>
            <p style={grey}>Recorded {when} · single lead ({s.lead}) · {Math.round(s.seconds)} s · {s.file}</p>
          </div>
          <div style={{ textAlign: "right", flexShrink: 0, maxWidth: "120mm" }}>
            <p><span style={grey}>The watch said:</span> <b>{s.watch.label ?? "no label"}</b></p>
            <p><span style={grey}>CardioSense read:</span> <b>{s.rhythm.status === "refused" ? "not read (recording not clear enough)" : likely.length ? likely.map((x) => x.name).join(", ") : "nothing called likely"}</b></p>
          </div>
        </div>
        <p style={{ fontFamily: "ui-monospace, monospace", fontSize: "8.5pt", marginBottom: "2mm" }}>
          {[rate.average_bpm != null && `Heart rate ${Math.round(rate.average_bpm)} bpm${rate.min_bpm != null && rate.max_bpm != null ? ` (${Math.round(rate.min_bpm)}–${Math.round(rate.max_bpm)})` : ""}`,
            s.beats.classifier ? `Beats: ${c.N} ordinary, ${c.S} early from the upper chambers (S), ${c.V} from the lower chambers (V)` : "Beats found, not typed",
            s.irregularity.verdict && `Rhythm regularity: ${s.irregularity.verdict}`,
            `Noise: ${s.noise.verdict}${s.noise.noisy_seconds ? ` (${Math.round(s.noise.noisy_seconds)} s)` : ""}`].filter(Boolean).join("  ·  ")}
        </p>
        <div style={{ display: "grid", gap: "2mm", justifyContent: "center" }}>{rows.map(([a, b]) => <Row key={a} s={s} t0={a} t1={b} />)}</div>
        {total < s.seconds - 0.5 && <p style={{ ...fine, marginTop: "1mm" }}>The file holds {Math.round(total)} s of the {Math.round(s.seconds)} s recording, so that is what is drawn.</p>}
        <div style={{ display: "flex", gap: "5mm", alignItems: "flex-end", marginTop: "2mm" }}>
          <p style={{ ...fine, flex: 1 }}>25 mm/s, 10 mm/mV, 1 mm squares; each row opens with a 1 mV calibration pulse (10 mm tall, 200 ms wide). S and V above the trace mark the extra beats the classifier found. {s.display.filter ? `Filtered: ${s.display.filter}.` : ""}</p>
          <div style={{ flexShrink: 0 }}>
            <CheckBar />
            <p style={{ ...fine, fontSize: "7pt", marginTop: "0.8mm", maxWidth: "50mm" }}>This bar is 5 cm. If it measures less, the page was scaled: print at 100% (actual size).</p>
          </div>
        </div>
        {s.explanation?.applies && why && <p style={{ marginTop: "2mm" }}><b>{why.strength === "explains" ? "Why the watch could not decide:" : "A possible reason the watch could not decide:"}</b> {why.finding}</p>}
        {note && (note.tags.length > 0 || note.text) && <p style={{ marginTop: "2mm" }}><b>How it felt:</b> {[...note.tags, note.text].filter(Boolean).join(", ")}</p>}
        <p style={{ ...fine, marginTop: "2mm" }}>
          One lead from a watch cannot show what a 12-lead ECG shows: no ST changes, axis or chamber size, and an extra beat from the upper chambers that comes barely early can be missed.
          {" "}CardioSense is not a medical device: please read the trace yourself.
        </p>
      </section>
    </div>
  );
}

"use client";
import { useLayoutEffect, useRef, useState } from "react";
import { groupCalls, measurementRows, modelLabel, pct, recordingFacts, statusCopy } from "@/lib/cardiosense/reading";
import { seeToday, unsettled, withDoubts } from "@/lib/cardiosense/safety";
import type { Analysis } from "@/lib/cardiosense/types";
import { translate, type Key } from "@/lib/i18n";
import type { ReadingMeta } from "@/lib/keep/types";
import { lostBeats } from "@/lib/see";
import { QrCode } from "@/components/share/QrCode";
import { PrintTrace } from "./PrintTrace";
import { formatDay } from "./useKeep";

type SheetKey = Extract<Key, `keep.print.sheet.${string}`>;
type SymptomKey = Extract<Key, `keep.symptoms.${string}`>;
/** The doctor's page is in English, whatever the screen language. */
const T = (k: SheetKey, slots?: Record<string, string | number>) => translate("en", k, slots);

/** Paper colours whatever the screen theme, and A4 landscape when printed. */
export const PRINT_CSS = `
.keep-paper{--ink:#0e141b;--ink-2:#48525f;--ink-3:#636d7b;--surface:#fff;--surface-2:#eef1f4;--line:#e0e4ea;--line-strong:#c9d0d9;
  color:#0e141b;background:#fff;font-size:10pt;line-height:1.35;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.keep-page{width:297mm;min-height:210mm;padding:8mm 10mm;box-sizing:border-box;background:#fff;margin:0 auto}
.keep-page + .keep-page{margin-top:6mm}
.keep-paper table{border-collapse:collapse;width:100%}
.keep-paper th,.keep-paper td{text-align:left;padding:1.2mm 2mm;border-bottom:0.2mm solid #d5dae1;vertical-align:top}
.keep-paper th{font-weight:600;color:#48525f;font-size:8.5pt}
@page{size:A4 landscape;margin:0}
@media print{
  html,body{background:#fff !important}
  body > header, body > footer, body > a, [data-noprint]{display:none !important}
  main{padding:0 !important;margin:0 !important;max-width:none !important}
  .keep-scroll{overflow:visible !important;padding:0 !important;border:0 !important;background:none !important}
  .keep-page{margin:0 !important;box-shadow:none !important;min-height:0 !important}
  .keep-page + .keep-page{break-before:page;page-break-before:always}
}`;

export function PrintSheet({ meta, analysis, personName, questions, link }: {
  meta: ReadingMeta; analysis: Analysis; personName: string;
  /** Before your appointment: the person's questions for the doctor, as they wrote or kept them. */
  questions?: string[];
  /** A share link the person made for a doctor and that still works: printed as a QR code on page 2. */
  link?: { url: string; until: string } | null;
}) {
  const a = withDoubts(analysis);
  const d = a.diagnosis;
  const read = d.status === "ok" || d.status === "caution";
  const g = groupCalls(d.statements);
  const lost = lostBeats(analysis), today = seeToday(d, a.safety), open = unsettled(d, a.safety)?.findings ?? [];
  const rows = a.diagnosis.status === "refused" ? [] : measurementRows(a.measurements, a.patient?.sex);
  const unc = a.measurements.delineation?.uncertainty_ms ?? {};
  const uOf = (key: string) => {
    const k = ({ pr: "pr_ms", qrs: "qrs_ms", qt: "qt_ms" } as const)[key as "pr"];
    const u = k ? unc[k] : null;
    return u != null && Number.isFinite(u) ? Math.round(u) : null;
  };
  const facts = recordingFacts(a);
  const quick = rows.filter((r) => !r.doubt && ["hr", "pr", "qrs", "qtcf", "axis"].includes(r.key)).map((r) => `${r.label} ${r.value} ${r.unit}`);
  const age = a.patient?.age, sex = a.patient?.sex;
  const disclaimer = T("keep.print.sheet.disclaimer");
  // printed, so the address is written out: what it can't do, for whoever holds the paper
  const limits = typeof window === "undefined" ? "" : `What CardioSense can\u2019t do: ${window.location.host}/limits`;
  const symptoms = meta.note?.tags.map((tag) => translate("en", `keep.symptoms.${tag}` as SymptomKey)) ?? [];
  // the questions go on page 2 when they fit, else on a page of their own (an A4 landscape page is 794 CSS px tall)
  const page2 = useRef<HTMLElement>(null);
  const sig = (questions ?? []).join("\u0001");
  const [own, setOwn] = useState({ sig: "", page: false });
  const ownPage = own.sig === sig && own.page;
  useLayoutEffect(() => {
    if (ownPage || !questions?.length || !page2.current) return;
    if (page2.current.getBoundingClientRect().height > A4_LANDSCAPE_PX + 0.5) setOwn({ sig, page: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig, ownPage]);

  return (
    <div className="keep-paper" data-trace>
      <section className="keep-page shadow-2" aria-label={T("keep.print.sheet.title")}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: "6mm", alignItems: "flex-start", marginBottom: "3mm" }}>
          <div style={{ minWidth: 0 }}>
            <p style={{ fontSize: "8pt", letterSpacing: "0.08em", textTransform: "uppercase", color: "#636d7b" }}>{T("keep.print.sheet.title")}</p>
            <p style={{ fontSize: "14pt", fontWeight: 600 }}>{personName && <>{personName} · </>}{meta.title}</p>
            <p style={{ color: "#48525f" }}>
              {T("keep.print.sheet.recorded")}: {meta.recordedAt ? formatDay(meta.recordedAt) : T("keep.print.sheet.unknown")} · {T("keep.print.sheet.saved")}: {formatDay(meta.savedAt)}
              {(age != null || sex) && <> · {T("keep.print.sheet.ageSex", { age: age ?? "–", sex: sex ?? "–" })}</>}
            </p>
          </div>
          <div style={{ textAlign: "right", flexShrink: 0 }}>
            <p style={{ fontWeight: 600 }}>{statusCopy(d).title}</p>
            <p style={{ color: "#48525f", maxWidth: "110mm" }}>{read ? (g.likely.length ? g.likely.map((s) => `${s.name} ${pct(s.probability)}`).join(", ") : T("keep.print.sheet.likelyNone")) : T("keep.print.sheet.notRead", { reason: d.reason ?? statusCopy(d).detail })}</p>
          </div>
        </div>
        {(today.length > 0 || open.length > 0 || lost) && (
          <div data-testid="print-safety" style={{ border: "0.4mm solid #0e141b", padding: "1.6mm 3mm", marginBottom: "2mm", fontSize: "9pt" }}>
            {today.map((x) => <p key={x.code}><b>Same day:</b> {x.en}{x.source ? <span style={{ color: "#48525f" }}> ({x.source.name})</span> : null}</p>)}
            {lost && <p><b>Seen in the trace, please check:</b> {lost.lost} of {lost.of} P waves with no QRS after {lost.lost === 1 ? "it" : "them"}{lost.row > 1 ? `, up to ${lost.row} in a row` : ""}. PR in ms, one by one: {lost.told.join(", ")}.</p>}
            {open.length > 0 && <p><b>Not settled, please compare with an older ECG:</b> {open.map((f) => `${f.name} (${pct(f.probability, 1)}, cut-off ${pct(f.threshold, 1)})`).join(", ")}</p>}
          </div>
        )}
        <p style={{ fontFamily: "ui-monospace, monospace", fontSize: "8.5pt", marginBottom: "2mm" }}>{quick.join("  ·  ")}</p>
        <div style={{ display: "flex", justifyContent: "center" }}>
          <PrintTrace display={a.display} notRecorded={T("keep.print.sheet.notRecorded")} />
        </div>
        <p style={{ marginTop: "2mm", fontSize: "8pt", color: "#48525f" }}>{T("keep.print.sheet.scale")}</p>
        <p style={{ marginTop: "1mm", fontSize: "8pt", color: "#48525f" }}>
          {d.model ? T("keep.print.sheet.model", { name: `${modelLabel(d.model.name)} (${d.model.name})`, version: d.model.version }) : T("keep.print.sheet.noModel")} · {disclaimer}
        </p>
      </section>

      <section ref={page2} className="keep-page shadow-2" aria-label={T("keep.print.sheet.page2")}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: "6mm" }}>
          <p style={{ fontSize: "8pt", letterSpacing: "0.08em", textTransform: "uppercase", color: "#636d7b" }}>{T("keep.print.sheet.title")} · {personName && <>{personName} · </>}{meta.title}</p>
          {link && (
            <div data-testid="print-qr" style={{ display: "flex", gap: "3mm", alignItems: "center", flexShrink: 0 }}>
              <p style={{ fontSize: "8.5pt", maxWidth: "42mm", textAlign: "right", color: "#48525f" }}>Scan to open this reading on a screen, with every lead to zoom and measure. Works until {link.until}.</p>
              <QrCode text={link.url} label="QR code that opens this reading" style={{ width: "26mm", height: "26mm" }} />
            </div>
          )}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8mm", marginTop: "3mm" }}>
          <div>
            <h2 style={{ fontSize: "11pt", fontWeight: 600, marginBottom: "1.5mm" }}>{T("keep.print.sheet.measurements")}</h2>
            {rows.length ? (
              <table>
                <thead><tr><th>{T("keep.print.sheet.measure")}</th><th>{T("keep.print.sheet.value")}</th><th>{T("keep.print.sheet.usual")}</th><th>{T("keep.print.sheet.method")}</th></tr></thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.key}>
                      <td>{r.label}</td>
                      <td style={{ fontFamily: "ui-monospace, monospace", fontWeight: r.outside ? 700 : 400, whiteSpace: "nowrap" }}>{r.value} {r.unit}</td>
                      <td>{r.usual}</td>
                      <td style={{ fontSize: "8.5pt", color: "#48525f" }}>
                        {r.source === "learned" ? T("keep.print.sheet.learned", { u: uOf(r.key) ?? "–" }) : r.source === "classical" ? T("keep.print.sheet.classical") : ""}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : <p>{a.measurements.reason ?? "–"}</p>}

            {d.status !== "refused" && a.measured_findings.length > 0 && (
              <>
                <h2 style={{ fontSize: "11pt", fontWeight: 600, margin: "4mm 0 1.5mm" }}>{T("keep.print.sheet.measured")}</h2>
                <ul style={{ paddingLeft: "4mm", listStyle: "disc" }}>
                  {a.measured_findings.map((f) => <li key={f.code}>{f.name}: {f.value}</li>)}
                </ul>
              </>
            )}

            <h2 style={{ fontSize: "11pt", fontWeight: 600, margin: "4mm 0 1.5mm" }}>{T("keep.print.sheet.symptoms")}</h2>
            <p data-testid="print-symptoms">
              {symptoms.length || meta.note?.text ? <>{symptoms.join(", ")}{symptoms.length && meta.note?.text ? ". " : ""}{meta.note?.text ? `“${meta.note.text}”` : ""}</> : T("keep.print.sheet.noSymptoms")}
            </p>

          </div>

          <div>
            {read ? (
              <>
                <h2 style={{ fontSize: "11pt", fontWeight: 600, marginBottom: "1.5mm" }}>{T("keep.print.sheet.likely")}</h2>
                {g.likely.length ? (
                  <table><tbody>
                    {g.likely.map((s) => (
                      <tr key={s.code}>
                        <td>{s.name} <span style={{ color: "#636d7b", fontSize: "8pt" }}>{s.code}</span></td>
                        <td style={{ fontFamily: "ui-monospace, monospace", whiteSpace: "nowrap" }}>{pct(s.probability, 1)}</td>
                        <td style={{ fontSize: "8pt", color: "#636d7b", whiteSpace: "nowrap" }}>{s.threshold != null ? T("keep.print.sheet.cutoff", { c: pct(s.threshold, 1) }) : ""}</td>
                      </tr>
                    ))}
                  </tbody></table>
                ) : <p>{T("keep.print.sheet.likelyNone")}</p>}
                {g.cantTell.length > 0 && (
                  <>
                    <h2 style={{ fontSize: "11pt", fontWeight: 600, margin: "4mm 0 1.5mm" }}>{T("keep.print.sheet.cantTell")}</h2>
                    <p style={{ fontSize: "8.5pt" }}>{g.cantTell.map((s) => `${s.name} ${pct(s.probability)}`).join(" · ")}</p>
                  </>
                )}
                {g.uncalled.length > 0 && (
                  <>
                    <h2 style={{ fontSize: "11pt", fontWeight: 600, margin: "4mm 0 1.5mm" }}>{T("keep.print.sheet.uncalled")}</h2>
                    <p style={{ fontSize: "8.5pt" }}>{g.uncalled.slice(0, 15).map((s) => `${s.name} ${pct(s.probability)}`).join(" · ")}</p>
                  </>
                )}
                {g.unlikely.length > 0 && <p style={{ marginTop: "2mm", color: "#48525f" }}>{T("keep.print.sheet.unlikely", { n: g.unlikely.length })}</p>}
              </>
            ) : (
              <p>{T("keep.print.sheet.notRead", { reason: d.reason ?? statusCopy(d).detail })}</p>
            )}

            <div style={{ marginTop: "4mm", fontSize: "8.5pt", color: "#48525f" }}>
              <p>{T("keep.print.sheet.quality", { verdict: a.quality?.verdict ?? "–" })}</p>
              <p>{T("keep.print.sheet.recording", { source: facts.source, seconds: facts.seconds, fs: facts.fs, leads: a.summary.leads_present.length })}</p>
              <p>{d.model ? T("keep.print.sheet.model", { name: `${modelLabel(d.model.name)} (${d.model.name})`, version: d.model.version }) : T("keep.print.sheet.noModel")}</p>
            </div>
            {!!questions?.length && !ownPage && <Questions items={questions} />}
          </div>
        </div>
        <div style={{ marginTop: "5mm", borderTop: "0.3mm solid #c9d0d9", paddingTop: "2mm", fontSize: "8.5pt" }}>
          <p style={{ fontWeight: 600 }}>{disclaimer} {limits}</p>
          {!!d.limitations?.length && <ul style={{ paddingLeft: "4mm", listStyle: "disc", color: "#48525f" }}>{d.limitations.map((l, i) => <li key={i}>{l}</li>)}</ul>}
          <p style={{ marginTop: "1.5mm", color: "#636d7b" }}>{T("keep.print.sheet.footer")}</p>
        </div>
      </section>

      {!!questions?.length && ownPage && (
        <section className="keep-page shadow-2" aria-label={translate("en", "guide.print.title")} data-testid="print-questions-page">
          <p style={{ fontSize: "8pt", letterSpacing: "0.08em", textTransform: "uppercase", color: "#636d7b" }}>{T("keep.print.sheet.title")} · {personName && <>{personName} · </>}{meta.title}</p>
          <div style={{ maxWidth: "190mm", marginTop: "3mm" }}><Questions items={questions} size="11pt" /></div>
          <p style={{ marginTop: "5mm", borderTop: "0.3mm solid #c9d0d9", paddingTop: "2mm", fontSize: "8.5pt", fontWeight: 600 }}>{disclaimer} {limits}</p>
        </section>
      )}
    </div>
  );
}

const A4_LANDSCAPE_PX = (210 / 25.4) * 96;

function Questions({ items, size = "9pt" }: { items: string[]; size?: string }) {
  return (
    <>
      <h2 style={{ fontSize: "11pt", fontWeight: 600, margin: "4mm 0 1mm" }}>{translate("en", "guide.print.title")}</h2>
      <ol data-testid="print-questions" style={{ paddingLeft: "5mm", listStyle: "decimal", fontSize: size }}>
        {items.map((q, i) => <li key={i} style={{ marginBottom: "0.5mm" }}>{q}</li>)}
      </ol>
    </>
  );
}

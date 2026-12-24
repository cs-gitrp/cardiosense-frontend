"use client";
/** The recovery key as a slip of paper: the groups to copy by hand, a QR code for a phone camera, and ways to keep it
 *  that are not this browser (print, a text file, the clipboard). Printing shows the slip alone. */
import { useState } from "react";
import { Copy, Download, Printer } from "lucide-react";
import { QrCode } from "@/components/share/QrCode";

export function KeySlip({ formatted, account }: { formatted: string; account?: string }) {
  const [copied, setCopied] = useState(false);
  const groups = formatted.split("-");
  const copy = async () => {
    try { await navigator.clipboard.writeText(formatted); setCopied(true); setTimeout(() => setCopied(false), 2400); } catch { /* the groups are on screen to copy by hand */ }
  };
  const download = () => {
    const text = [
      "CardioSense recovery key", "", formatted, "",
      "This key opens the readings you keep in sync. Nobody can reset it: CardioSense never receives it.",
      "Keep it with your papers. Type it on a new device, or scan the code on the printed slip.",
      ...(account ? ["", `Account: ${account}`] : []),
    ].join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
    a.download = "cardiosense-recovery-key.txt";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  return (
    <div className="ks-wrap">
      <figure className="ks" data-print-only-this>
        <figcaption className="ks-head">
          <span className="kick">Recovery key</span>
          <span className="ks-for">CardioSense · My heart sync</span>
        </figcaption>
        <div className="ks-body">
          <ol className="ks-groups font-mono" aria-label="The recovery key, in groups of four">
            {groups.map((g, i) => <li key={i}><span aria-hidden>{String(i + 1).padStart(2, "0")}</span>{g}</li>)}
          </ol>
          <QrCode text={formatted} label="The same key as a code a phone camera can read" className="ks-qr" />
        </div>
        <p className="ks-fine">Opens the readings you keep in sync. Nobody can reset it: CardioSense never receives it.</p>
      </figure>
      <div className="ks-acts">
        <button type="button" className="btn-secondary" onClick={() => window.print()}><Printer size={16} aria-hidden /> Print the slip</button>
        <button type="button" className="btn-ghost" onClick={download}><Download size={16} aria-hidden /> Save as a text file</button>
        <button type="button" className="btn-ghost" onClick={copy}><Copy size={16} aria-hidden /> {copied ? "Copied" : "Copy"}</button>
        <span role="status" className="sr-only">{copied ? "The key was copied." : ""}</span>
      </div>
    </div>
  );
}

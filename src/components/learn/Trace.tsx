"use client";
/** One finding's trace, set on its resting line. The page's scale comes from CSS (--lx-mm, the width of one paper
 *  millimetre), so every trace under the same rule is drawn alike and the row knows its height before the data comes. */
import { LeadRun } from "@/components/reading/LeadRun";
import { useT } from "@/lib/i18n/useT";
import { REST_AT, specimenFor, type Beat } from "./beats";

const PAD = 14;   // px around the trace for the pen and line ends (the same in learn.css)

export function Trace({ code, beat, on, flat }: { code: string; beat: Beat | undefined; on: boolean; flat?: boolean }) {
  const t = useT(), s = specimenFor(code);
  if (!s) return <span className="lx-trace lx-trace-none">{t("learn.index.noExample")}</span>;
  return (
    <>
      <span className="lx-trace" style={{ ["--up" as string]: s.up, ["--dn" as string]: s.dn }} data-long={s.room === "one" ? undefined : ""}>
        <LeadRun strip={beat} on={on} flat={flat} lazy rest={REST_AT[code]} at={(cv) => { const mm = parseFloat(getComputedStyle(cv).getPropertyValue("--lx-mm")) || 5; return { pps: 25 * mm, ppv: 10 * mm, y0: s.up * 10 * mm + PAD }; }} />
      </span>
      <span className="lx-below" style={{ ["--dn" as string]: s.dn }} />
    </>
  );
}

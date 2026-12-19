"use client";
/** Words every place that names a saved reading shares: how it was read, its date, its key numbers. */
import type { ReadingMeta } from "@/lib/keep/types";
import { useT } from "@/lib/i18n/useT";
import { useLens } from "@/lib/prefs/useLens";
import { formatDay } from "./useKeep";

export function useStatusText() {
  const t = useT();
  return (s: ReadingMeta["summary"]["status"]) =>
    s === "ok" ? t("keep.timeline.read") : s === "caution" ? t("keep.timeline.caution") : s === "refused" ? t("keep.timeline.notRead") : t("keep.timeline.noReading");
}

/** The date a reading is known by: when it was recorded if the person said, else when it was saved. */
export function useWhen() {
  const t = useT();
  return (r: ReadingMeta) => (r.recordedAt ? t("keep.timeline.recorded", { date: formatDay(r.recordedAt) }) : t("keep.timeline.saved", { date: formatDay(r.savedAt) }));
}

/** Key numbers, by lens: Me the heart rate; Learner and Clinician add QRS and QTc. */
export function KeyNumbers({ r }: { r: ReadingMeta }) {
  const t = useT();
  const lens = useLens();
  const s = r.summary;
  const items = [
    s.hr != null && s.status !== "refused" && t("keep.timeline.hr", { v: Math.round(s.hr) }),
    lens !== "me" && s.qrs != null && t("keep.timeline.qrs", { v: Math.round(s.qrs) }),
    lens !== "me" && s.qtc != null && t("keep.timeline.qtc", { v: Math.round(s.qtc) }),
  ].filter(Boolean) as string[];
  if (!items.length) return null;
  return <span className="kp-nums font-mono">{items.join(" · ")}</span>;
}

/** A reading's own name. A demo says so, since its title is what its cardiologists reported, not what was read here. */
export function useOwnName() {
  const t = useT();
  return (r: Pick<ReadingMeta, "title" | "source">) => (r.source.kind === "demo" || r.source.kind === "example" ? t("keep.strip.demo", { title: r.title }) : r.title);
}

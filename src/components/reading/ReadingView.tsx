"use client";
import { EcgViewer } from "@/components/ecg";
import { SeeYourHeart } from "@/components/see";
import { WhereYouLand } from "@/components/hood/WhereYouLand";
import { splitNotes } from "@/lib/cardiosense/reading";
import type { Analysis } from "@/lib/cardiosense/types";
import { CallList, EmergencyBanner } from "./CallList";
import { WhyPanel } from "./WhyPanel";
import { TwoReaders } from "./Criteria";
import { explain, problemMarks } from "@/lib/cardiosense/explain";
import { useT } from "@/lib/i18n/useT";
import { usePrefsOptional } from "@/lib/prefs/PrefsProvider";
import {
  FindingsPanel,
  LimitsPanel,
  MeasurementsPanel,
  NotesPanel,
  QualityPanel,
  RecordingPanel,
  RoutingNote,
  StatusHeader,
} from "./Panels";

export interface ReadingViewProps {
  analysis: Analysis;
  /** What was read: "Demo: atrial fibrillation", a file name... */
  title: string;
  /** Shown above the title, e.g. "Saved example, not a live reading". */
  badge?: React.ReactNode;
  actions?: React.ReactNode;
}

/** Everything the API says about one ECG, in reading order: verdict, the trace, the calls, then the details. */
export function ReadingView({ analysis: a, title, badge, actions }: ReadingViewProps) {
  const d = a.diagnosis;
  const t = useT();
  const dark = usePrefsOptional()?.resolvedTheme === "dark";
  const problems = explain(a);
  // electrode-swap sentences are explained (with a diagram) in the panel below, not repeated as notes
  const notes = splitNotes(d).notes.filter((n) => !/^Lead I{1,2} looks inverted/.test(n));
  const marks = problemMarks(a, problems);
  const read = d.status === "ok" || d.status === "caution";
  return (
    <article className="space-y-5" aria-label={t("reading.readingOf", { title })}>
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          {badge}
          <h1 className="display-m break-words text-ink">{title}</h1>
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </header>

      {read && <EmergencyBanner statements={d.statements} />}
      <StatusHeader d={d} />
      <RoutingNote d={d} />
      <NotesPanel notes={notes} title={d.status === "caution" ? t("reading.whyCaution") : t("reading.notes")} />

      <WhyPanel a={a} problems={problems} />

      <EcgViewer data={a.display} title={title} theme={dark ? "dark" : "light"}
        attributions={marks.length ? marks : null} attributionLabel={marks.length ? t("why.titleCaution") : undefined} />
      <SeeYourHeart analysis={a} />
      <WhereYouLand analysis={a} title={title} />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="space-y-3">
          <h2 className="font-display text-lg font-semibold text-ink">{t("reading.whatRead")}</h2>
          {read ? (
            <>
              <CallList statements={d.statements} criteria={a.criteria} />
              <TwoReaders criteria={a.criteria} statements={d.statements} />
            </>
          ) : (
            <p className="rounded-[14px] border border-line bg-surface px-5 py-4 text-sm text-ink-2">
              {d.status === "refused" ? t("reading.noneRefused") : t("reading.noneNoModel")}
            </p>
          )}
        </div>
        <div className="space-y-5">
          <MeasurementsPanel m={a.measurements} sex={a.patient.sex} />
          <FindingsPanel findings={a.measured_findings} />
          <QualityPanel q={a.quality} />
          <RecordingPanel a={a} />
        </div>
      </div>

      <LimitsPanel a={a} />
    </article>
  );
}

"use client";
import { useMemo } from "react";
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
import { AppointmentCard } from "@/components/guide/AppointmentCard";
import { useAskLabel, useGuideDock } from "@/components/guide/GuidePanel";
import type { GuideSource } from "@/lib/guide/client";
import { anyUrgent, isPhotoAnalysis, translatorRows } from "@/lib/cardiosense/photo";
import { PhotoPanel } from "@/components/photo/PhotoPanel";
import { Translator, UrgentPrint } from "@/components/photo/Translator";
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
  /** The guide: a demo is sent to it by id (`demoId`); anything else as the reading itself. A reading saved in My
   * heart passes its id, so edited appointment questions are kept with it. */
  guide?: { demoId?: string | null; savedId?: string };
  /** A photo reading: the picture to draw the traced lines over (an object or data URL), null when not available. */
  photoSrc?: string | null;
}

/** Everything the API says about one ECG, in reading order: verdict, the trace, the calls, then the details. */
export function ReadingView({ analysis: a, title, badge, actions, guide, photoSrc = null }: ReadingViewProps) {
  const d = a.diagnosis;
  const t = useT();
  const dark = usePrefsOptional()?.resolvedTheme === "dark";
  const problems = explain(a);
  // electrode-swap sentences are explained (with a diagram) in the panel below, not repeated as notes
  const notes = splitNotes(d).notes.filter((n) => !/^Lead I{1,2} looks inverted/.test(n));
  const marks = problemMarks(a, problems);
  const read = d.status === "ok" || d.status === "caution";
  const demoId = guide?.demoId;
  const source: GuideSource = useMemo(
    () => (demoId ? { kind: "demo", id: demoId, analysis: a } : { kind: "reading", analysis: a }),
    [demoId, a],
  );
  const dock = useGuideDock(source, title);
  const askLabel = useAskLabel(source);
  const photo = isPhotoAnalysis(a) ? a : null;
  const printUrgent = !!photo && anyUrgent(translatorRows(photo.printout, "en"));
  const viewer = (
    <EcgViewer data={a.display} title={title} theme={dark ? "dark" : "light"}
      attributions={marks.length ? marks : null} attributionLabel={marks.length ? t("why.titleCaution") : undefined}
      onAsk={dock.openWith} askLabel={askLabel} />
  );
  return (
    <article className="space-y-5 pb-16" aria-label={t("reading.readingOf", { title })}>
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          {badge}
          <h1 className="display-m break-words text-ink">{title}</h1>
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </header>

      {printUrgent && <UrgentPrint />}
      {read && <EmergencyBanner statements={d.statements} />}
      <div data-guide-panel="status"><StatusHeader d={d} /></div>
      <RoutingNote d={d} />
      <NotesPanel notes={notes} title={d.status === "caution" ? t("reading.whyCaution") : t("reading.notes")} />

      <WhyPanel a={a} problems={problems} />

      {photo ? (
        <>
          <PhotoPanel a={photo} src={photoSrc} signal={viewer} />
          <Translator p={photo.printout} showUrgent={false} />
        </>
      ) : (
        <div data-guide-panel="trace">{viewer}</div>
      )}
      <SeeYourHeart analysis={a} />
      <WhereYouLand analysis={a} title={title} />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="space-y-3" data-guide-panel="calls">
          <h2 className="font-display text-lg font-semibold text-ink">{t("reading.whatRead")}</h2>
          {read ? (
            <>
              <CallList statements={d.statements} criteria={a.criteria} />
              <div data-guide-panel="criteria"><TwoReaders criteria={a.criteria} statements={d.statements} /></div>
            </>
          ) : (
            <p className="rounded-[14px] border border-line bg-surface px-5 py-4 text-sm text-ink-2">
              {d.status === "refused" ? t("reading.noneRefused") : t("reading.noneNoModel")}
            </p>
          )}
        </div>
        <div className="space-y-5">
          <div data-guide-panel="measurements"><MeasurementsPanel m={a.measurements} sex={a.patient.sex} /></div>
          <FindingsPanel findings={a.measured_findings} />
          <div data-guide-panel="quality"><QualityPanel q={a.quality} /></div>
          <RecordingPanel a={a} />
        </div>
      </div>

      <AppointmentCard source={source} savedId={guide?.savedId} />

      <LimitsPanel a={a} />
      {dock.launcher}
      {dock.panel}
    </article>
  );
}

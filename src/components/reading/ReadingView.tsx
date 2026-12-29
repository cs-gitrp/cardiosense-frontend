"use client";
import { TwoBeats } from "@/components/see/TwoBeats";
import "@/components/twin/twin.css";
import { caliperReference } from "@/lib/cardiosense/caliperRef";
import { OwnLesson } from "./OwnLesson";
import { useMemo } from "react";
import { EcgViewer } from "@/components/ecg";
import { SeeYourHeart } from "@/components/see";
import { WhereYouLand } from "@/components/hood/WhereYouLand";
import { splitNotes } from "@/lib/cardiosense/reading";
import { isChild, withDoubts } from "@/lib/cardiosense/safety";
import { fullyMeasured } from "@/lib/cardiosense/words";
import type { Analysis } from "@/lib/cardiosense/types";
import "./reading.css";
import { Opening } from "./Opening";
import { Rail, type Stop } from "./Rail";
import { CallList, EmergencyBanner } from "./CallList";
import { WhyPanel } from "./WhyPanel";
import { HeartAge } from "@/components/age/HeartAge";
import { Council } from "./Council";
import { NormalTwin, twinOf } from "@/components/twin";
import { explain, problemMarks } from "@/lib/cardiosense/explain";
import { useT } from "@/lib/i18n/useT";
import { usePrefsOptional } from "@/lib/prefs/PrefsProvider";
import { AppointmentCard } from "@/components/guide/AppointmentCard";
import { useAskLabel, useGuideDock } from "@/components/guide/GuidePanel";
import type { GuideSource } from "@/lib/guide/client";
import { anyUrgent, isPhotoAnalysis, translatorRows, weakLeads, worthAgain } from "@/lib/cardiosense/photo";
import { PhotoAgainLine, type Again } from "@/components/photo/PhotoAgain";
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

const STOPS: Stop[] = [
  { id: "answer", name: "Answer" }, { id: "trace", name: "Trace" }, { id: "findings", name: "Findings" }, { id: "beat", name: "One beat" }, { id: "alike", name: "ECGs like it" }, { id: "doctor", name: "For your doctor" },
];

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
  /** Beside the answer: an offer to read the same recording again, knowing whose heart it is. */
  whose?: React.ReactNode;
  /** A photo reading: the picture to draw the traced lines over (an object or data URL), null when not available. */
  photoSrc?: string | null;
  /** Take the photo again, or choose another file: only where a new reading can start. */
  photoAgain?: Again;
}

/** Everything the API says about one ECG, answer first: what was found, the trace it came from, every
 * call, one beat measured, ECGs like it, and questions for the doctor. */
export function ReadingView({ analysis, title, badge, actions, guide, whose, photoSrc = null, photoAgain }: ReadingViewProps) {
  const a = useMemo(() => withDoubts(analysis), [analysis]);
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
  const calRef = useMemo(() => caliperReference(a), [a]);
  const photo = isPhotoAnalysis(a) ? a : null;
  const weak = photo ? weakLeads(photo.image) : null;
  const printUrgent = !!photo && anyUrgent(translatorRows(photo.printout, "en"));
  const viewer = (
    <EcgViewer data={a.display} title={title} theme={dark ? "dark" : "light"}
      attributions={marks.length ? marks : null} attributionLabel={marks.length ? t("why.titleCaution") : undefined}
      onAsk={dock.openWith} askLabel={askLabel} caliperRef={calRef} />
  );
  return (
    <article className="rd" aria-label={t("reading.readingOf", { title })}>
      {printUrgent && <UrgentPrint />}
      {read && <EmergencyBanner statements={d.statements} />}

      <div id="answer">
        <Opening a={a} title={title} demo={!!demoId} badge={badge} actions={actions}>
          {isChild(d) ? <p className="text-ink-2">The trace below is exactly what was recorded. Nothing was read from it.</p>
            : <><div data-guide-panel="status"><StatusHeader d={d} /></div><RoutingNote d={d} /></>}
        </Opening>
      </div>
      {photo && worthAgain(weak, d.status) && <PhotoAgainLine weak={weak} again={photoAgain} pdf={photo.image.kind === "pdf"} />}
      {whose}
      {(notes.length > 0 || problems.length > 0) && (
        <div className="rd-why">
          <NotesPanel notes={notes} title={d.status === "caution" ? t("reading.whyCaution") : t("reading.notes")} />
          <WhyPanel a={a} problems={problems} />
        </div>
      )}

      <div id="trace" className="rd-trace">
        {photo ? (
          <>
            <PhotoPanel a={photo} src={photoSrc} signal={viewer} again={photoAgain} />
            <Translator p={photo.printout} showUrgent={false} />
          </>
        ) : (
          <div data-guide-panel="trace">{viewer}</div>
        )}
      </div>

      {read && <section id="findings" className="rd-calls" data-guide-panel="calls" aria-labelledby="calls-h">
        <h2 id="calls-h" className="display-l">{t("reading.whatRead")}</h2>
        <CallList statements={d.statements} criteria={a.criteria} measured={fullyMeasured(d)} analysis={a} />
        <div data-guide-panel="criteria"><Council council={a.council} criteria={a.criteria} statements={d.statements} /></div>
      </section>}

      {/* a refused recording gets no numbers and no conclusions: whatever noise would "measure" is not this heart */}
      {d.status !== "refused" && <><div id="beat">
        <SeeYourHeart analysis={a} measures={
          <div data-guide-panel="measurements"><MeasurementsPanel m={a.measurements} sex={a.patient.sex} /></div>
        } />
      </div>
      <TwoBeats analysis={a} />
      <OwnLesson analysis={a} />
      <NormalTwin twin={twinOf(a)} />
      <HeartAge analysis={a} />
      <div id="alike"><WhereYouLand analysis={a} title={title} onAsk={dock.ask} /></div>
      <div id="doctor"><AppointmentCard source={source} savedId={guide?.savedId} /></div></>}

      <div className="rd-small">
        {d.status !== "refused" && <FindingsPanel findings={a.measured_findings} />}
        <div data-guide-panel="quality"><QualityPanel q={a.quality} /></div>
        <RecordingPanel a={a} />
        <LimitsPanel a={a} />
      </div>
      <Rail stops={STOPS}>{dock.launcher}</Rail>
      {dock.panel}
    </article>
  );
}

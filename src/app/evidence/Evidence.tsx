"use client";
import "./evidence.css";
import { useCallback, useEffect, useState } from "react";
import { HeartAgeEvidence } from "@/components/age/HeartAgeEvidence";
import { getModels } from "@/lib/cardiosense/client";
import { getFailureIndex, type FailureIndex } from "@/lib/cardiosense/hood/api";
import type { ModelInfo } from "@/lib/cardiosense/types";
import { Part } from "@/components/system/Part";
import { useLanding } from "@/components/system/useLanding";
import { ErrorState, Working } from "@/components/system/States";
import { useT } from "@/lib/i18n/useT";
import { useLens } from "@/lib/prefs/useLens";
import { Proof } from "@/components/proof/Proof";
import { CouncilWorth } from "./CouncilWorth";
import { TwinChecks } from "./TwinChecks";
import { Field } from "./Field";
import { CriteriaSection, ExternalSection, GallerySection, HoodLinks } from "./HoodSections";
import { Ladder } from "./Ladder";
import { Readers } from "./Readers";
import { SubgroupsSection } from "./Subgroups";
import { BeatChecks } from "./BeatChecks";
import { SignalChecks } from "./SignalChecks";
import { Infarcts } from "./Infarcts";
import { AbroadGrid } from "./AbroadGrid";
import { GuideChecks } from "./GuideChecks";
import { PhotoChecks } from "./PhotoChecks";

const ORDER = (m: ModelInfo) => (m.route ? 3 : m.role === "primary" ? 0 : m.input.accepts_missing ? 2 : 1);

/** Evidence: a crowd of test ECGs that sorts itself by what the reader got right and wrong, then every number behind it. */
export default function Evidence() {
  const t = useT();
  const lens = useLens(); useLanding();
  const [models, setModels] = useState<ModelInfo[] | null>(null), [error, setError] = useState<unknown>(null), [chosen, setChosen] = useState<string | null>(null);
  const [index, setIndex] = useState<FailureIndex | null>(null), [failed, setFailed] = useState<unknown>(null);
  const load = useCallback(() => {
    setError(null); setModels(null);
    getModels().then((m) => setModels([...m].sort((a, b) => ORDER(a) - ORDER(b)))).catch(setError);
  }, []);
  const loadIndex = useCallback(() => {
    setFailed(null); setIndex(null);
    const ctrl = new AbortController();
    getFailureIndex(ctrl.signal).then(setIndex).catch((e) => { if (!ctrl.signal.aborted) setFailed(e); });
    return () => ctrl.abort();
  }, []);
  useEffect(load, [load]);
  useEffect(() => loadIndex(), [loadIndex]);
  const selected = models?.find((m) => m.name === chosen) ?? models?.[0], primary = models?.[0];
  const n = primary?.statements.find((s) => s.test)?.test?.n;

  return (
    <div className="ev">
      <Part name="The numbers"><Proof after="every-result" /></Part>
      <header className="ev-open" id="every-result">
        <h2 className="display-l">{n ? n.toLocaleString("en-US") : "Thousands of"} ECGs it had never met</h2>
        <div>
          <p className="lede">{t(`hood.ev.lead.${lens}`, { min: 10 })}</p>
          <HoodLinks />
        </div>
      </header>
      {error ? <ErrorState error={error} onRetry={load} /> : failed ? <ErrorState error={failed} onRetry={loadIndex} />
        : index && n ? <Part name="The crowd of test ECGs"><Field index={index} n={n} /></Part> : <div className="ev-wait"><Working label={t("hood.ev.models.loading")} /></div>}
      {models && selected && <Part name="The readers"><Readers models={models} selected={selected} onSelect={setChosen} /></Part>}
      {selected && <Part name="The findings, ranked"><Ladder m={selected} /></Part>}
      <Part name="The infarcts it raises" at="infarcts"><Infarcts /></Part>
      <Part name="What the three readers’ agreement is worth"><CouncilWorth /></Part>
      <Part name="The normal twin’s results"><TwinChecks /></Part>
      <Part name="How each beat and P wave is found" at="every-signal"><SignalChecks /></Part>
      <Part name="The beat classifier’s results" at="extra-beats"><BeatChecks /></Part>
      <Part name="CardioBot’s results" at="cardiobot"><GuideChecks /></Part>
      <Part name="The photo reading results" at="photos"><PhotoChecks /></Part>
      <Part name="The results at other hospitals"><ExternalSection /></Part>
      <Part name="Finding by finding, abroad" at="abroad"><AbroadGrid /></Part>
      <Part name="The results by sex and age"><SubgroupsSection /></Part>
      <Part name="The textbook rules’ results"><CriteriaSection /></Part>
      <Part name="Heart age’s results"><HeartAgeEvidence /></Part>
      <Part name="The failure gallery"><GallerySection index={index} failed={failed} retry={loadIndex} /></Part>
      {primary && (
        <section className="ev-last">
          <p className="title-sub">{t("shell.disclaimer")}</p>
          {primary.limitations && <ul>{primary.limitations.map((l) => <li key={l}>{l}</li>)}</ul>}
        </section>
      )}
    </div>
  );
}

"use client";
import Link from "next/link";
import { useState } from "react";
import { EcgViewer } from "@/components/ecg";
import { Segmented } from "@/components/ui/Segmented";
import { examplesFor, nameFor } from "@/lib/cardiosense/findings/atlas";
import { learnHref } from "@/lib/cardiosense/findings/slug";
import { useT } from "@/lib/i18n/useT";
import { usePrefsOptional } from "@/lib/prefs/PrefsProvider";
import { useLens } from "@/lib/prefs/useLens";
import { useEcg } from "./useEcg";

/** Real fold-10 PTB-XL ECGs labelled with this finding, in the viewer. Says so plainly when there are none. */
export function ExampleEcgs({ code }: { code: string }) {
  const t = useT();
  const lens = useLens();
  const dark = usePrefsOptional()?.resolvedTheme === "dark";
  const list = examplesFor(code);
  const [i, setI] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const ex = list[i];
  const load = useEcg(ex?.path, attempt);

  return (
    <section aria-labelledby="ex-h" className="sp-ex">
      <div className="sp-ex-head">
        <div>
          <h2 id="ex-h" className="display-l">{t("learn.examples.title")}</h2>
          {list.length > 0 && <p>{t(list.length > 1 ? "learn.examples.intro" : "learn.examples.introOne")}</p>}
        </div>
        {list.length > 1 && (
          <Segmented
            label={t("learn.examples.pick")}
            value={String(i)}
            options={list.map((_, k) => ({ value: String(k), label: String(k + 1) }))}
            onChange={(v) => setI(Number(v))}
          />
        )}
      </div>

      {!ex ? (
        <p className="sp-ex-none">{t("learn.examples.none")}</p>
      ) : (
        <>
          {load.k === "ok" ? (
            <EcgViewer data={load.data} title={t("learn.examples.record", { id: ex.ecg_id })} theme={dark ? "dark" : "light"} maxHeight={560} />
          ) : load.k === "error" ? (
            <div role="alert" className="sp-ex-wait">
              <p>{t("learn.examples.failed")}</p>
              <button type="button" className="btn-secondary" onClick={() => setAttempt((a) => a + 1)}>{t("learn.examples.retry")}</button>
            </div>
          ) : (
            <div className="sp-ex-wait" role="status">{t("learn.examples.loading")}</div>
          )}
          <div className="sp-ex-foot">
            <p>
              <b>{t("learn.examples.record", { id: ex.ecg_id })}</b>
              {lens === "clinician" && ex.likelihood > 0 && <>. {t("learn.examples.likelihood", { l: ex.likelihood })}</>}
              {lens !== "me" && ex.labels.some((c) => c !== code) && (
                <span>
                  {t("learn.examples.alsoLabelled")}:{" "}
                  {ex.labels.filter((c) => c !== code).map((c, k) => (
                    <span key={c}>
                      {k ? ", " : ""}
                      <Link href={learnHref(c)}>{nameFor(c)}</Link>
                      {lens === "clinician" && <span className="font-mono"> ({c})</span>}
                    </span>
                  ))}
                </span>
              )}
            </p>
            <p>{t("learn.examples.notYours")}</p>
            <p><a href="https://doi.org/10.13026/kfzx-aw45" target="_blank" rel="noopener noreferrer">{t("learn.examples.credit")}</a></p>
          </div>
        </>
      )}
    </section>
  );
}

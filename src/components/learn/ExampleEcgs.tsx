"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { EcgViewer, type EcgData } from "@/components/ecg";
import { Segmented } from "@/components/ui/Segmented";
import { examplesFor, nameFor, type Example } from "@/lib/cardiosense/findings/atlas";
import { learnHref } from "@/lib/cardiosense/findings/slug";
import { useT } from "@/lib/i18n/useT";
import { usePrefsOptional } from "@/lib/prefs/PrefsProvider";
import { useLens } from "@/lib/prefs/useLens";

type Load = { k: "loading" } | { k: "ok"; data: EcgData } | { k: "error" };

function useExample(ex: Example | undefined, attempt: number): Load {
  const [state, setState] = useState<Load>({ k: "loading" });
  useEffect(() => {
    if (!ex) return;
    const ctrl = new AbortController();
    setState({ k: "loading" });
    fetch(ex.path, { signal: ctrl.signal })
      .then((r) => {
        if (!r.ok) throw new Error(String(r.status));
        return r.json();
      })
      .then((doc: { ecg: EcgData }) => setState({ k: "ok", data: doc.ecg }))
      .catch(() => {
        if (!ctrl.signal.aborted) setState({ k: "error" });
      });
    return () => ctrl.abort();
  }, [ex, attempt]);
  return state;
}

/** Real fold-10 PTB-XL ECGs labelled with this finding, in the viewer. Says so plainly when there are none. */
export function ExampleEcgs({ code }: { code: string }) {
  const t = useT();
  const lens = useLens();
  const dark = usePrefsOptional()?.resolvedTheme === "dark";
  const list = examplesFor(code);
  const [i, setI] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const ex = list[i];
  const load = useExample(ex, attempt);

  return (
    <section aria-labelledby="ex-h" className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="max-w-2xl">
          <h2 id="ex-h" className="font-display text-lg font-semibold text-ink">{t("learn.examples.title")}</h2>
          {list.length > 0 && (
            <p className="text-sm text-ink-2">{t(list.length > 1 ? "learn.examples.intro" : "learn.examples.introOne")}</p>
          )}
        </div>
        {list.length > 1 && (
          <Segmented
            label={t("learn.examples.pick")}
            value={String(i)}
            size="sm"
            options={list.map((_, k) => ({ value: String(k), label: String(k + 1) }))}
            onChange={(v) => setI(Number(v))}
          />
        )}
      </div>

      {!ex ? (
        <p className="rounded-[14px] border border-line bg-surface-2 px-5 py-4 text-sm text-ink-2">{t("learn.examples.none")}</p>
      ) : (
        <>
          {load.k === "ok" ? (
            <EcgViewer data={load.data} title={t("learn.examples.record", { id: ex.ecg_id })} theme={dark ? "dark" : "light"} maxHeight={560} />
          ) : load.k === "error" ? (
            <div role="alert" className="rounded-[14px] border border-line bg-surface-2 px-5 py-4 text-sm text-ink-2">
              <p>{t("learn.examples.failed")}</p>
              <button type="button" className="btn-secondary mt-3" onClick={() => setAttempt((a) => a + 1)}>{t("learn.examples.retry")}</button>
            </div>
          ) : (
            <div className="flex h-[280px] items-center justify-center rounded-[14px] border border-line bg-surface-2 text-sm text-ink-3" role="status">
              {t("learn.examples.loading")}
            </div>
          )}
          <div className="space-y-1 text-[13px] text-ink-3">
            <p>
              <span className="font-mono">{t("learn.examples.record", { id: ex.ecg_id })}</span>
              {lens === "clinician" && ex.likelihood > 0 && <> · {t("learn.examples.likelihood", { l: ex.likelihood })}</>}
            </p>
            {lens !== "me" && ex.labels.some((c) => c !== code) && (
              <p>
                {t("learn.examples.alsoLabelled")}:{" "}
                {ex.labels.filter((c) => c !== code).map((c, k) => (
                  <span key={c}>
                    {k ? ", " : ""}
                    <Link href={learnHref(c)} className="text-ink-2 underline decoration-line-strong underline-offset-2 hover:text-heart">
                      {nameFor(c)}
                    </Link>
                    {lens === "clinician" && <span className="font-mono text-[11px]"> ({c})</span>}
                  </span>
                ))}
              </p>
            )}
            <p>{t("learn.examples.notYours")}</p>
            <p>
              <a href="https://doi.org/10.13026/kfzx-aw45" target="_blank" rel="noopener noreferrer" className="underline decoration-line-strong underline-offset-2 hover:text-heart">
                {t("learn.examples.credit")}
              </a>
            </p>
          </div>
        </>
      )}
    </section>
  );
}

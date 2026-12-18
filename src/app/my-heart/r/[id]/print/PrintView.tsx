"use client";
import Link from "next/link";
import { ArrowLeft, Printer } from "lucide-react";
import { PRINT_CSS, PrintSheet } from "@/components/keep/PrintSheet";
import { useKeepQuery } from "@/components/keep/useKeep";
import { Working } from "@/components/system/States";
import { useT } from "@/lib/i18n/useT";
import { useState } from "react";
import { usePrintQuestions } from "@/components/guide/usePrintQuestions";
import type { Profile } from "@/lib/keep/types";

const nameForDoctor = (p: Profile | undefined) => (!p ? "" : p.self && p.name === "Me" ? "" : p.name);

export default function PrintView({ id }: { id: string }) {
  const t = useT();
  const q = useKeepQuery(async (s) => {
    const r = await s.reading(id);
    return r ? { ...r, profile: (await s.profiles()).find((p) => p.id === r.meta.profileId) } : null;
  }, [id]);
  const ready = q.state === "ready" && q.data ? q.data : null;
  const questions = usePrintQuestions(ready ? id : null, ready?.analysis ?? null);
  const [withQuestions, setWithQuestions] = useState(true);

  if (q.state === "loading") return <Working label={t("keep.reading.loading")} />;
  if (q.state === "error" || !q.data) {
    return (
      <div className="panel mx-auto max-w-2xl p-8">
        <h1 className="display-m text-ink">{t("keep.reading.notFound")}</h1>
        <p className="mt-2 text-ink-2">{t("keep.reading.notFoundBody")}</p>
        <Link href="/my-heart" className="btn-primary mt-5"><ArrowLeft size={15} aria-hidden /> {t("keep.reading.back")}</Link>
      </div>
    );
  }
  const { meta, analysis, profile } = q.data;
  return (
    <div className="space-y-5">
      <style dangerouslySetInnerHTML={{ __html: PRINT_CSS }} />
      <div data-noprint className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0 max-w-2xl">
          <Link href={`/my-heart/r/${meta.id}`} className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-2 hover:text-heart">
            <ArrowLeft size={15} aria-hidden /> {t("keep.print.back")}
          </Link>
          <h1 className="display-m mt-2 text-ink">{t("keep.print.title")}</h1>
          <p className="mt-1 text-sm text-ink-2">{t("keep.print.hint")}</p>
          <p className="text-sm text-ink-3">{t("keep.print.language")}</p>
          {questions.state === "ready" && questions.questions.length > 0 && (
            <label className="mt-3 inline-flex cursor-pointer items-center gap-2 text-sm text-ink">
              <input type="checkbox" className="h-4 w-4 accent-[color:var(--heart)]" checked={withQuestions} onChange={(e) => setWithQuestions(e.target.checked)} />
              {t("guide.print.include")}
            </label>
          )}
          {questions.state === "loading" && <p className="mt-2 text-sm text-ink-3" role="status">{t("guide.print.loading")}</p>}
          {questions.state === "failed" && <p className="mt-2 text-sm text-ink-3">{t("guide.print.failed")}</p>}
        </div>
        <button type="button" className="btn-primary" onClick={() => window.print()}><Printer size={15} aria-hidden /> {t("keep.print.download")}</button>
      </div>
      <div tabIndex={0} role="region" aria-label={t("keep.print.title")} className="keep-scroll overflow-x-auto rounded-[14px] border border-line bg-surface-3 py-5">
        <PrintSheet meta={meta} analysis={analysis} personName={nameForDoctor(profile)}
          questions={withQuestions && questions.state === "ready" ? questions.questions : undefined} />
      </div>
    </div>
  );
}

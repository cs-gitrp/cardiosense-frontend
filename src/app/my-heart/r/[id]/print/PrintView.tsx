"use client";
import "./print.css";
import Link from "next/link";
import { Printer } from "lucide-react";
import { PRINT_CSS, PrintSheet } from "@/components/keep/PrintSheet";
import { useKeepQuery } from "@/components/keep/useKeep";
import { Working } from "@/components/system/States";
import { useT } from "@/lib/i18n/useT";
import { useState } from "react";
import { usePrintQuestions } from "@/components/guide/usePrintQuestions";
import type { Profile } from "@/lib/keep/types";
import { useMyShares } from "@/components/share/ShareReading";
import { formatDay } from "@/components/keep/useKeep";
import { shareUrl } from "@/lib/share/share";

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
  const forDoctor = useMyShares(id).find((s) => s.for === "doctor");
  const [withQr, setWithQr] = useState(true);

  if (q.state === "loading") return <Working page label={t("keep.reading.loading")} />;
  if (q.state === "error" || !q.data) {
    return (
      <div className="pv-lost">
        <h1 className="display-l">{t("keep.reading.notFound")}</h1>
        <p className="lede">{t("keep.reading.notFoundBody")}</p>
        <Link href="/my-heart" className="btn-primary">{t("keep.reading.back")}</Link>
      </div>
    );
  }
  const { meta, analysis, profile } = q.data;
  return (
    <div className="pv">
      <style dangerouslySetInnerHTML={{ __html: PRINT_CSS }} />
      <header data-noprint className="pv-head">
        <div>
          <Link href={`/my-heart/r/${meta.id}`} className="pv-back">{t("keep.print.back")}</Link>
          <h1 className="display-l">{t("keep.print.title")}</h1>
        </div>
        <div>
          <p className="lede">{t("keep.print.hint")}</p>
          <p className="pv-fine">{t("keep.print.language")}</p>
          {questions.state === "ready" && questions.questions.length > 0 && (
            <label className="pv-with"><input type="checkbox" checked={withQuestions} onChange={(e) => setWithQuestions(e.target.checked)} /><i aria-hidden />{t("guide.print.include")}</label>
          )}
          {forDoctor ? (
            <label className="pv-with"><input type="checkbox" checked={withQr} onChange={(e) => setWithQr(e.target.checked)} /><i aria-hidden />Print the QR code of your doctor&rsquo;s link. Anyone who scans the page can open the reading.</label>
          ) : (
            <p className="pv-fine">Want a QR code on it, so the doctor can open the reading? Make a doctor&rsquo;s link first, with Share on the reading.</p>
          )}
          {questions.state === "loading" && <p className="pv-fine" role="status">{t("guide.print.loading")}</p>}
          {questions.state === "failed" && <p className="pv-fine">{t("guide.print.failed")}</p>}
          <button type="button" className="btn-primary" onClick={() => window.print()}><Printer size={16} aria-hidden /> {t("keep.print.download")}</button>
        </div>
      </header>
      <div tabIndex={0} role="region" aria-label={t("keep.print.title")} className="keep-scroll pv-desk">
        <PrintSheet meta={meta} analysis={analysis} personName={nameForDoctor(profile)}
          questions={withQuestions && questions.state === "ready" ? questions.questions : undefined}
          link={forDoctor && withQr ? { url: shareUrl(forDoctor), until: formatDay(forDoctor.expiresAt.slice(0, 10)) } : null} />
      </div>
    </div>
  );
}

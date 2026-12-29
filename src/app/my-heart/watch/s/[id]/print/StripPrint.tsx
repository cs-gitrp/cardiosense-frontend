"use client";
import "@/app/my-heart/r/[id]/print/print.css";
import Link from "next/link";
import { Printer } from "lucide-react";
import { PRINT_CSS } from "@/components/keep/PrintSheet";
import { useKeepQuery } from "@/components/keep/useKeep";
import { Working } from "@/components/system/States";
import { StripSheet } from "@/components/watch/StripSheet";
import type { Profile } from "@/lib/keep/types";

const nameForDoctor = (p: Profile | undefined) => (!p ? "" : p.self && p.name === "Me" ? "" : p.name);

export default function StripPrint({ id }: { id: string }) {
  const q = useKeepQuery(async (s) => {
    const r = await s.strip(id);
    return r ? { ...r, profile: (await s.profiles()).find((p) => p.id === r.meta.profileId) } : null;
  }, [id]);
  if (q.state === "loading") return <Working page label="Opening the strip" />;
  if (q.state === "error" || !q.data) {
    return (
      <div className="pv-lost">
        <h1 className="display-l">This strip isn&rsquo;t on this device</h1>
        <p className="lede">It may have been deleted, or saved in another browser.</p>
        <Link href="/my-heart/watch" className="btn-primary">Back to the watch diary</Link>
      </div>
    );
  }
  const { meta, strip, profile } = q.data;
  return (
    <div className="pv">
      <style dangerouslySetInnerHTML={{ __html: PRINT_CSS }} />
      <header data-noprint className="pv-head">
        <div>
          <Link href={`/my-heart/watch/s/${encodeURIComponent(meta.id)}`} className="pv-back">Back to the strip</Link>
          <h1 className="display-l">A page for your doctor</h1>
        </div>
        <div>
          <p className="lede">The whole strip at true paper scale, what the watch said and what CardioSense read, on one A4 page.</p>
          <p className="pv-fine">Print it, or choose &ldquo;Save as PDF&rdquo; in the print window.</p>
          <button type="button" className="btn-primary" onClick={() => window.print()}><Printer size={16} aria-hidden /> Print or save as PDF</button>
        </div>
      </header>
      <div tabIndex={0} role="region" aria-label="The page for your doctor" className="keep-scroll pv-desk">
        <StripSheet meta={meta} strip={strip} personName={nameForDoctor(profile)} note={meta.note} />
      </div>
    </div>
  );
}

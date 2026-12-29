"use client";
/** Second-degree block on two real hearts: the drawn heart beats when that person's did, the ladder shows every signal's
 *  way down, and the ones that never arrive leave the lower chambers still. */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Theatre } from "@/components/see/Theatre";
import { signalsOf } from "@/components/see/ladder";
import { buildSee, type SeeData } from "@/lib/see";
import check from "@/lib/see/atria-check.json";
import type { Statement } from "@/lib/cardiosense/types";

type Ok = Extract<SeeData, { ok: true }>;
export interface Stored { id: number; fs: number; leads: string[]; uv: number[][] }
/** What each recording's report says, in PTB-XL. */
export const HEARTS = [
  { id: 1222, pick: "Later, later, gone", who: "A 71-year-old man", report: "Second degree AV block of Wenckebach type", codes: ["2AVB"] },
  { id: 8048, pick: "One in three", who: "A 58-year-old man", report: "Marked bradycardia due to 3:1 AV block", codes: ["2AVB", "CRBBB"] },
] as const;

export function openStored(d: Stored, codes: readonly string[]): SeeData {
  const statements = codes.map((code) => ({ code, name: code, call: "likely" }) as unknown as Statement);
  return buildSee({
    display: { fs: d.fs, leads: d.leads, units: "uV", signal: d.uv[0].map((_, i) => d.uv.map((l) => l[i])) } as never,
    measurements: { ok: false } as never, diagnosis: { status: "ok", statements } as never,
  });
}

const list = (v: string[]) => (v.length < 2 ? v.join("") : `${v.slice(0, -1).join(", ")} and ${v[v.length - 1]}`);
/** The first run of signals that ends with one lost, as it was measured. */
function firstRun(see: Ok) {
  const all = signalsOf(see, see.atria!).list, end = all.findIndex((x) => x.to === null);
  return all.slice(0, end).map((x) => x.ms!);
}

export function MissingBeat() {
  const [at, setAt] = useState(0), [got, setGot] = useState<Record<number, Stored>>({}), [failed, setFailed] = useState(false), [near, setNear] = useState(false);
  const box = useRef<HTMLDivElement>(null), heart = HEARTS[at], d = got[heart.id];
  useEffect(() => {
    if (!box.current || typeof IntersectionObserver === "undefined") { setNear(true); return; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setNear(true); io.disconnect(); } }, { rootMargin: "700px" });
    io.observe(box.current);
    return () => io.disconnect();
  }, []);
  const load = useCallback((id: number) => {
    setFailed(false);
    fetch(`/examples/block/${id}.json`).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); }).then((x: Stored) => setGot((g) => ({ ...g, [id]: x }))).catch(() => setFailed(true));
  }, []);
  useEffect(() => { if (near && !got[heart.id]) load(heart.id); }, [near, heart.id, got, load]);
  const see = useMemo(() => (d ? openStored(d, heart.codes) : null), [d, heart.codes]);
  const title = <h2 id="missing-h" className="display-xl">The beat that goes missing</h2>;
  const run = see?.ok && see.atria ? firstRun(see) : [];
  return (
    <div ref={box} id="missing" className="missing">
      {see?.ok && see.atria ? (
        <Theatre key={heart.id} mid see={see} name="The beat that goes missing" bpm={null} title={title}
          chooser={<><p>Whose heart</p><ul>{HEARTS.map((h, i) => <li key={h.id}><button type="button" aria-pressed={i === at} onClick={() => setAt(i)}>{h.pick}</button></li>)}</ul></>}>
          <p className="lede">
            {at === 0
              ? `The upper chambers call on time, every time. The gate between them and the lower ones answers later and later: ${list(run.map(String))} milliseconds. Then it doesn’t answer at all, and it all starts again.`
              : "The upper chambers call, and call, and call. The gate below them opens for one signal in three, so the heart beats slowly however fast it is asked to."}
          </p>
          <p className="missing-who">{heart.who}. The report reads “{heart.report}”. PTB-XL {heart.id}, <a href="https://physionet.org/content/ptb-xl/1.0.3/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>.</p>
        </Theatre>
      ) : (
        <section className="stage stage-mid night night-under bleed stage-wait" aria-labelledby="missing-h">
          {title}
          {failed ? <div role="alert"><p className="lede">This recording could not be opened.</p><button type="button" className="btn-secondary mt-5" onClick={() => load(heart.id)}>Try again</button></div> : <p className="lede" role="status">Opening the recording</p>}
        </section>
      )}
      <p className="missing-how">
        <b>Every time on the ladder is measured, not drawn.</b> CardioSense finds each P wave by itself, even one that lands on a T wave. We set it beside two cardiologists’ marks on {check.isp.records} public ECGs. It read{" "}
        {check.isp.read} of them, found {Math.floor(check.isp.sensitivity * 100)} of every 100 P waves there, and {Math.floor(check.isp.precision * 100)} of every 100 it found were right. The other {check.isp.records - check.isp.read} it left alone.{" "}
        <a href="https://zenodo.org/records/14679837" target="_blank" rel="noopener noreferrer">ISP delineation dataset, Zenodo</a>
      </p>
    </div>
  );
}

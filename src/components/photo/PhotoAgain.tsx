"use client";
/** A photo that was read but not all of it came through: which leads didn't, the piece of the person's own picture each
 *  one sits on (so they can see the fold or the glare themselves), and one tap back to the camera. */
import { useId } from "react";
import { Camera, FileUp } from "lucide-react";
import { cropOf, tracePath, turnTransform, type PhotoImage, type Turn, type Weak } from "@/lib/cardiosense/photo";

export const listOf = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
const CROPS = 4;

export interface Again { /** the camera, open and ready */ camera: () => void; /** back to choosing a file */ file: () => void }

/** "V4 didn't fully come through", or a count once naming them stops helping. */
export function weakHead(w: Weak): string {
  const all = [...w.little, ...w.missing];
  return all.length > 4 ? `${all.length} of 12 leads didn\u2019t fully come through` : `${listOf(all)} didn\u2019t fully come through`;
}

function Buttons({ again, pdf }: { again: Again; pdf: boolean }) {
  const cam = <button key="c" type="button" className={pdf ? "btn-secondary" : "btn-primary"} onClick={again.camera}><Camera size={15} aria-hidden /> {pdf ? "Photograph the printout" : "Take it again"}</button>;
  const file = <button key="f" type="button" className={pdf ? "btn-primary" : "btn-secondary"} onClick={again.file}><FileUp size={15} aria-hidden /> {pdf ? "Choose a clearer file" : "Use a scan or PDF"}</button>;
  return <div className="ph-ag-acts">{pdf ? [file, cam] : [cam, file]}</div>;
}

/** The short version, right under the answer, when so much is missing that it matters before anything else. */
export function PhotoAgainLine({ weak, again, pdf }: { weak: Weak; again?: Again; pdf: boolean }) {
  return (
    <aside className="ph-ag-line" aria-label="Part of the picture is missing">
      <p><b>{weakHead(weak)} in this {pdf ? "PDF" : "photo"}.</b> A clearer picture gives the reader more to go on. <a href="#photo-again">See what it missed</a></p>
      {again && <Buttons again={again} pdf={pdf} />}
    </aside>
  );
}

export function PhotoAgain({ image, src, turn, weak, again, pdf }: { image: PhotoImage; src: string | null; turn: Turn; weak: Weak; again?: Again; pdf: boolean }) {
  const id = useId();
  const v = { w: image.width, h: image.height, turn };
  const crops = weak.little.flatMap((lead) => {
    const l = image.leads[lead], c = cropOf(l?.boxes ?? [], v);
    return c ? [{ lead, c, d: tracePath(l.traces ?? []), pct: image.quality?.leads?.[lead]?.recovered ?? null }] : [];
  });
  const shown = crops.slice(0, CROPS), rest = crops.slice(CROPS).map((x) => x.lead);
  return (
    <div className="ph-ag" id="photo-again" role="group" aria-labelledby={id}>
      <div className="ph-ag-say">
        <h3 id={id} className="display-m">{weakHead(weak)}</h3>
        {weak.little.length > 0 && (
          <p>{shown.length ? <>Here {shown.length === 1 ? "is the piece" : "are the pieces"} of your {pdf ? "page" : "picture"} where the line got lost. {pdf ? "Is it faint, or crossed by writing?" : "Look for a fold, a shadow, glare or blur, and fix that."}</> : <>Less than half of {weak.little.length === 1 ? "its line" : "each line"} could be followed.</>}</p>
        )}
        {weak.missing.length > 0 && <p>{listOf(weak.missing)} {weak.missing.length === 1 ? "wasn\u2019t" : "weren\u2019t"} found on the page. Get every lead and its printed name inside the picture.</p>}
        {!pdf && <p>Flat on a table, even light, the paper filling the frame. A scan, or the PDF from the clinic, reads best of all.</p>}
        {again && <Buttons again={again} pdf={pdf} />}
      </div>
      {shown.length > 0 && (
        <ul className="ph-ag-crops" data-n={shown.length}>
          {shown.map(({ lead, c, d, pct }) => (
            <li key={lead}>
              <svg className={src ? "on-photo" : undefined} viewBox={`${c.x} ${c.y} ${c.w} ${c.h}`} role="img" aria-label={`Lead ${lead} in your ${pdf ? "page" : "picture"}, with the part we could follow drawn over it`}>
                <g transform={turnTransform(v)}>
                  {src && <image href={src} x={0} y={0} width={image.width} height={image.height} preserveAspectRatio="none" />}
                  <path d={d} fill="none" stroke="var(--heart)" strokeWidth={Math.max(c.w, c.h * 2) / 170} strokeLinejoin="round" strokeLinecap="round" />
                </g>
              </svg>
              <p><b>{lead}</b>{pct !== null && <> {Math.round(pct * 100)}% followed</>}</p>
            </li>
          ))}
          {rest.length > 0 && <li className="ph-ag-rest">And {listOf(rest)}, the same way.</li>}
        </ul>
      )}
    </div>
  );
}

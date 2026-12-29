"use client";
import "@/components/hood/rooms.css";
import { useState } from "react";
import Link from "next/link";
import { fair } from "@/lib/cardiosense/hood/fair";
import external from "@/lib/cardiosense/hood/data/external.json";
import ptbxl from "@/lib/cardiosense/hood/data/ptbxl.json";
import { WorldMap, type Marker } from "@/components/hood/WorldMap";
import { f2, f3, int, pc, signed3 } from "@/lib/cardiosense/hood/format";
import { IMAGE_DB } from "@/lib/cardiosense/hood/datasets";
import { ASKS, SOURCES, sourceOf } from "@/lib/cardiosense/hood/sources";
import { useT } from "@/lib/i18n/useT";
import type { Key } from "@/lib/i18n";
import { useLens } from "@/lib/prefs/useLens";
import { facts } from "@/components/ui/facts";

type Served = { n_files: number; answered: number; macro_auc_answered: number; statements_mapped: number };

/** Every place on the map. Coordinates are the city's (or the country's middle when the source names no city);
 * Ningbo is drawn a little south-east so it does not hide Shaoxing. */
export const SITES: { id: string; lon: number; lat: number; kind: Marker["kind"]; source?: string; licence?: string }[] = [
  { id: "ptbxl", lon: 13.4, lat: 52.5, kind: "learned", source: "https://doi.org/10.13026/kfzx-aw45", licence: "CC BY 4.0" },
  { id: "georgia_us", lon: -84.4, lat: 33.7, kind: "tested", source: "https://physionet.org/content/challenge-2021/", licence: "CC BY 4.0" },
  { id: "code_test", lon: -43.9, lat: -19.9, kind: "tested", source: "https://doi.org/10.5281/zenodo.3765780", licence: "CC BY 4.0" },
  { id: "cpsc2018_china", lon: 104, lat: 35, kind: "tested", source: "https://physionet.org/content/challenge-2021/", licence: "CC BY 4.0" },
  { id: "sph_shandong_china", lon: 117, lat: 36.7, kind: "tested", source: "https://doi.org/10.6084/m9.figshare.c.5779802", licence: "CC0" },
  { id: "chapman_shaoxing_china", lon: 120.6, lat: 30, kind: "tested", source: "https://physionet.org/content/challenge-2021/", licence: "CC BY 4.0" },
  { id: "ningbo_china", lon: 125, lat: 26.5, kind: "tested", source: "https://physionet.org/content/challenge-2021/", licence: "CC BY 4.0" },
  { id: "chongqing", lon: 106.5, lat: 29.6, kind: "tested", source: "https://doi.org/10.6084/m9.figshare.29925314", licence: "CC0" },
  { id: "image_db", lon: 10.9, lat: 59.9, kind: "photos", source: "https://arxiv.org/abs/2409.16612" },
];

export default function DataMap() {
  const t = useT();
  const lens = useLens();
  const served = external.served as Record<string, Served>;
  const ref = external.ptbxl_fold10.macro_auc;
  const cq = external.chongqing.targets;
  const slotsAcs = { stemi: f2(cq.STEMI.any_infarct), nstemi: f2(cq.NSTEMI.any_infarct) };
  const markers: Marker[] = SITES.map((s, i) => ({ id: s.id, n: i + 1, lon: s.lon, lat: s.lat, kind: s.kind, label: `${i + 1}. ${t(`hood.data.sites.${s.id}` as Key)}, ${t(`hood.data.places.${s.id}` as Key)}` }));
  const result = (id: string): { text: string; drop?: string } => {
    if (served[id]) return { text: `${f3(fair.sites[id]?.there.auc ?? served[id].macro_auc_answered)} · ${t("hood.data.answered", { a: pc(served[id].answered) })}`, drop: fair.sites[id] ? signed3(-fair.sites[id].drop.auc) : undefined };
    if (id === "code_test") return { text: t("hood.data.codeResult", { auc: f3(external.code_test.macro_auc), k: external.code_test.statements }) };
    if (id === "chongqing") return { text: t("hood.data.acsResult", slotsAcs) };
    return { text: "" };
  };
  const tested = SITES.filter((s) => s.kind === "tested");
  const n = (id: string) => (served[id] ? int(served[id].n_files) : id === "code_test" ? int(external.code_test.n) : id === "chongqing" ? int(external.chongqing.n_sample) : "–");
  const [on, setOn] = useState("georgia_us");
  const site = SITES.find((x) => x.id === on)!, here = result(on);
  return (
    <div className="hr">
      <header className="dm-open">
        <h1 className="display-l">Learned in one country, tested in three more</h1>
        <p className="lede">{t(`hood.data.lead.${lens}`)}</p>
      </header>

      <figure className="dm-world bleed">
        <WorldMap markers={markers} label={t("hood.data.mapLabel")} on={on} onPick={setOn} />
        <figcaption>
          <ol className="dm-places" aria-label="Places on the map">
            {SITES.map((x, i) => (
              <li key={x.id}><button type="button" aria-pressed={on === x.id} data-kind={x.kind} onClick={() => setOn(x.id)}><i aria-hidden>{i + 1}</i>{t(`hood.data.sites.${x.id}` as Key)}</button></li>
            ))}
          </ol>
          <div className="dm-now" aria-live="polite" key={on}>
            <p className="kick">{site.kind === "learned" ? t("hood.data.legendLearned") : site.kind === "tested" ? t("hood.data.legendTested") : t("hood.data.photos")}</p>
            <p className="title-sub">{t(`hood.data.places.${on}` as Key)}</p>
            {served[on] ? <p className="dm-score"><span className="figure">{f3(fair.sites[on]?.there.auc ?? served[on].macro_auc_answered)}</span><span>macro AUC on {int(served[on].n_files)} ECGs<small>{here.drop} {t("hood.data.cols.drop")}</small></span></p>
              : on === "ptbxl" ? <p className="dm-score"><span className="figure">{f3(ref)}</span><span>macro AUC on the {int(ptbxl.test_fold_records)} ECGs kept back for testing</span></p>
              : here.text ? <p>{here.text}</p> : null}
          </div>
        </figcaption>
      </figure>

      <section aria-labelledby="learned-h" className="hr-two">
        <h2 id="learned-h" className="display-m">{t("hood.data.learned")}</h2>
        <div className="hr-text">
          <p>{t("hood.data.ptbxl", { records: int(ptbxl.records), patients: int(ptbxl.patients), from: ptbxl.first_year, to: ptbxl.last_year, test: int(ptbxl.test_fold_records), auc: f3(ref) })}</p>
          <p className="hr-fine"><a href={SITES[0].source} target="_blank" rel="noopener noreferrer">{t("hood.common.credit")}</a></p>
        </div>
      </section>

      <section aria-labelledby="tested-h">
        <h2 id="tested-h" className="display-m">{t("hood.data.tested")}</h2>
        <div ref={facts} data-stack className="tbl hr-gap" tabIndex={0} role="region" aria-label="Each collection’s results">
          <table style={{ minWidth: 760 }}>
            <thead>
              <tr>
                <th scope="col">{t("hood.data.cols.name")}</th>
                <th scope="col">{t("hood.data.cols.n")}</th>
                <th scope="col">{t("hood.data.cols.result")}</th>
                <th scope="col">{t("hood.data.cols.drop")}</th>
                <th scope="col">{t("hood.data.cols.licence")}</th>
              </tr>
            </thead>
            <tbody>
              {tested.map((s) => {
                const r = result(s.id);
                return (
                  <tr key={s.id} data-on={on === s.id || undefined} onPointerEnter={() => setOn(s.id)}>
                    <th scope="row">
                      <span className="dm-n">{SITES.indexOf(s) + 1}</span> 
                      {t(`hood.data.sites.${s.id}` as Key)}
                      <small>{t(`hood.data.places.${s.id}` as Key)} · {t("hood.data.useExternal")}</small>
                    </th>
                    <td className="n">{n(s.id)}</td>
                    <td>{r.text}</td>
                    <td className="n">{r.drop ?? "–"}</td>
                    <td className="hr-fine">
                      {s.licence ?? ""}{s.licence && s.source ? " · " : ""}
                      {s.source ? <a href={s.source} target="_blank" rel="noopener noreferrer">{t("hood.data.source")}</a> : !s.licence && "–"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="hr-note">{t("hood.data.dropNote", { ref: f3(ref) })}</p>
        <p className="hr-gap"><Link href="/evidence" className="pen-link">{t("hood.nav.evidence")}</Link></p>
      </section>

      <section aria-labelledby="photos-h" className="hr-two">
        <h2 id="photos-h" className="display-m">{t("hood.data.photos")}</h2>
        <div className="hr-text">
          <p>{t("hood.data.imageDb", { d0: int(IMAGE_DB.d0), d0test: int(IMAGE_DB.d0Test) })}</p>
          <p className="hr-fine"><a href={SITES[SITES.length - 1].source} target="_blank" rel="noopener noreferrer">The database&rsquo;s paper</a>. {sourceOf("image_db")!.note}</p>
        </div>
      </section>

      <section aria-labelledby="beats-h" className="hr-two">
        <h2 id="beats-h" className="display-m">Watch strips: learned in Boston, tested in St Petersburg</h2>
        <div className="hr-text">
          <p>
            Watch strips are read beat by beat by a separate, single-lead classifier. It learned from MIT-BIH, recorded in Boston
            between 1975 and 1979, and was tested on MIT-BIH recordings from people it never saw and on INCART, from St Petersburg.
            Watches record lead I, which MIT-BIH does not have, so its lead I numbers come from INCART alone.
          </p>
          <p className="hr-fine"><Link href="/evidence#extra-beats" className="pen-link">How well it reads extra beats</Link></p>
        </div>
      </section>

      <section aria-labelledby="src-h">
        <h2 id="src-h" className="display-m">Every source, and what its licence asks of us</h2>
        <div ref={facts} data-stack className="tbl hr-gap dm-src" tabIndex={0} role="region" aria-label="Every source and its licence">
          <table style={{ minWidth: 820 }}>
            <thead><tr><th scope="col">Source</th><th scope="col">What we use it for</th><th scope="col">Licence</th><th scope="col">What the licence asks</th></tr></thead>
            <tbody>
              {SOURCES.map((s) => (
                <tr key={s.id}>
                  <th scope="row"><a href={s.url} target="_blank" rel="noopener noreferrer">{s.name}</a><small>{s.where}{s.kind === "software" ? " · software" : ""}</small></th>
                  <td>{s.use}</td>
                  <td>{s.licence ? <span className="dm-lic">{s.licence}</span> : <span className="dm-lic" data-none>Not stated</span>}</td>
                  <td className="hr-fine">{s.licence ? ASKS[s.licence] : s.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="hr-note">Licences as each source states them, checked on 23 December 2026. Nothing here is a person&rsquo;s own upload: those are never kept.</p>
      </section>

      <section aria-labelledby="claim-h">
        <h2 id="claim-h" className="display-m">{t("hood.data.notClaim")}</h2>
        <div className="dm-claims">
          <p className="cal" data-testid="claim-acs">{t("hood.data.claim.acs", slotsAcs)}</p>
          <p>{t("hood.data.claim.abroad")}</p>
          <p>{t("hood.data.claim.device")}</p>
        </div>
        <p className="hr-gap"><Link href="/limits" className="pen-link">{t("footer.limits")}</Link></p>
      </section>
    </div>
  );
}

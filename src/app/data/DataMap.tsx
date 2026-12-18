"use client";
import Link from "next/link";
import external from "@/lib/cardiosense/hood/data/external.json";
import ptbxl from "@/lib/cardiosense/hood/data/ptbxl.json";
import { WorldMap, type Marker } from "@/components/hood/WorldMap";
import { f2, f3, int, pc, signed3 } from "@/lib/cardiosense/hood/format";
import { IMAGE_DB } from "@/lib/cardiosense/hood/datasets";
import { useT } from "@/lib/i18n/useT";
import type { Key } from "@/lib/i18n";
import { useLens } from "@/lib/prefs/useLens";

type Served = { n_files: number; answered: number; macro_auc_answered: number; statements_mapped: number };

/** Every place on the map. Coordinates are the city's (or the country's middle when the source names no city);
 * Ningbo is drawn a little south-east so it does not hide Shaoxing. */
export const SITES: { id: string; lon: number; lat: number; kind: Marker["kind"]; source?: string; licence?: string }[] = [
  { id: "ptbxl", lon: 13.4, lat: 52.5, kind: "learned", source: "https://doi.org/10.13026/kfzx-aw45", licence: "CC BY 4.0" },
  { id: "georgia_us", lon: -84.4, lat: 33.7, kind: "tested", source: "https://physionet.org/content/challenge-2021/" },
  { id: "code_test", lon: -43.9, lat: -19.9, kind: "tested", source: "https://doi.org/10.5281/zenodo.3765780" },
  { id: "cpsc2018_china", lon: 104, lat: 35, kind: "tested", source: "https://physionet.org/content/challenge-2021/" },
  { id: "sph_shandong_china", lon: 117, lat: 36.7, kind: "tested" },
  { id: "chapman_shaoxing_china", lon: 120.6, lat: 30, kind: "tested", source: "https://physionet.org/content/challenge-2021/" },
  { id: "ningbo_china", lon: 125, lat: 26.5, kind: "tested", source: "https://physionet.org/content/challenge-2021/" },
  { id: "chongqing", lon: 106.5, lat: 29.6, kind: "tested", source: "https://doi.org/10.6084/m9.figshare.29925314", licence: "CC0" },
  { id: "image_db", lon: 10.9, lat: 59.9, kind: "photos", source: "https://physionet.org/content/ecg-image-database/" },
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
    if (served[id]) return { text: `${f3(served[id].macro_auc_answered)} · ${t("hood.data.answered", { a: pc(served[id].answered) })}`, drop: signed3(served[id].macro_auc_answered - ref) };
    if (id === "code_test") return { text: t("hood.data.codeResult", { auc: f3(external.code_test.macro_auc), k: external.code_test.statements }) };
    if (id === "chongqing") return { text: t("hood.data.acsResult", slotsAcs) };
    return { text: "" };
  };
  const tested = SITES.filter((s) => s.kind === "tested");
  const n = (id: string) => (served[id] ? int(served[id].n_files) : id === "code_test" ? int(external.code_test.n) : id === "chongqing" ? int(external.chongqing.n_sample) : "–");
  return (
    <div className="space-y-10">
      <header className="max-w-3xl space-y-3">
        <p className="label-mono">{t("hood.data.eyebrow")}</p>
        <h1 className="display-l text-ink">{t("hood.data.title")}</h1>
        <p className="text-ink-2">{t(`hood.data.lead.${lens}`)}</p>
      </header>

      <figure className="panel space-y-3 p-4">
        <WorldMap markers={markers} label={t("hood.data.mapLabel")} />
        <figcaption className="flex flex-wrap gap-4 text-xs text-ink-2">
          <span className="inline-flex items-center gap-1.5"><span aria-hidden className="h-3 w-3 rounded-full bg-heart" /> {t("hood.data.legendLearned")}</span>
          <span className="inline-flex items-center gap-1.5"><span aria-hidden className="h-3 w-3 rounded-full border border-ink bg-surface" /> {t("hood.data.legendTested")}</span>
          <span className="inline-flex items-center gap-1.5"><span aria-hidden className="h-3 w-3 rounded-[3px] border border-ink bg-surface" /> {t("hood.data.photos")}</span>
        </figcaption>
      </figure>

      <section aria-labelledby="learned-h" className="space-y-2">
        <h2 id="learned-h" className="display-m text-ink"><span className="font-mono text-base text-ink-3">1 </span>{t("hood.data.learned")}</h2>
        <p className="max-w-3xl text-ink-2">
          {t("hood.data.ptbxl", { records: int(ptbxl.records), patients: int(ptbxl.patients), from: ptbxl.first_year, to: ptbxl.last_year, test: int(ptbxl.test_fold_records), auc: f3(ref) })}
        </p>
        <p className="text-xs text-ink-3"><a className="underline decoration-line-strong underline-offset-2 hover:text-heart" href={SITES[0].source} target="_blank" rel="noopener noreferrer">{t("hood.common.credit")}</a></p>
      </section>

      <section aria-labelledby="tested-h" className="space-y-3">
        <h2 id="tested-h" className="display-m text-ink">{t("hood.data.tested")}</h2>
        <div className="relative overflow-x-auto rounded-[14px] border border-line bg-surface" tabIndex={0}>
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="border-b border-line bg-surface-2 text-xs text-ink-3">
              <tr>
                <th scope="col" className="px-4 py-2.5 font-medium">{t("hood.data.cols.name")}</th>
                <th scope="col" className="px-3 py-2.5 font-medium">{t("hood.data.cols.n")}</th>
                <th scope="col" className="px-3 py-2.5 font-medium">{t("hood.data.cols.result")}</th>
                <th scope="col" className="px-3 py-2.5 font-medium">{t("hood.data.cols.drop")}</th>
                <th scope="col" className="px-3 py-2.5 font-medium">{t("hood.data.cols.licence")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {tested.map((s) => {
                const r = result(s.id);
                return (
                  <tr key={s.id}>
                    <th scope="row" className="px-4 py-2.5 font-normal">
                      <span className="font-mono text-xs text-ink-3">{SITES.indexOf(s) + 1} </span>
                      <span className="text-ink">{t(`hood.data.sites.${s.id}` as Key)}</span>
                      <span className="block text-xs text-ink-3">{t(`hood.data.places.${s.id}` as Key)} · {t("hood.data.useExternal")}</span>
                    </th>
                    <td className="px-3 py-2.5 font-mono tabular-nums text-ink-2">{n(s.id)}</td>
                    <td className="px-3 py-2.5 text-ink">{r.text}</td>
                    <td className="px-3 py-2.5 font-mono tabular-nums text-ink-2">{r.drop ?? "–"}</td>
                    <td className="px-3 py-2.5 text-xs text-ink-2">
                      {s.licence ?? ""}{s.licence && s.source ? " · " : ""}
                      {s.source ? <a href={s.source} target="_blank" rel="noopener noreferrer" className="underline decoration-line-strong underline-offset-2 hover:text-heart">{t("hood.data.source")}</a> : !s.licence && "–"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-ink-3">{t("hood.data.dropNote", { ref: f3(ref) })}</p>
        <p className="text-sm"><Link href="/evidence" className="font-medium text-heart hover:underline">{t("hood.nav.evidence")}</Link></p>
      </section>

      <section aria-labelledby="photos-h" className="space-y-2">
        <h2 id="photos-h" className="display-m text-ink"><span className="font-mono text-base text-ink-3">{SITES.length} </span>{t("hood.data.photos")}</h2>
        <p className="max-w-3xl text-ink-2">{t("hood.data.imageDb", { d0: int(IMAGE_DB.d0), d0test: int(IMAGE_DB.d0Test) })}</p>
        <p className="text-xs text-ink-3"><a className="underline decoration-line-strong underline-offset-2 hover:text-heart" href={SITES[SITES.length - 1].source} target="_blank" rel="noopener noreferrer">{t("hood.data.source")}</a></p>
      </section>

      <section aria-labelledby="claim-h" className="space-y-3">
        <h2 id="claim-h" className="display-m text-ink">{t("hood.data.notClaim")}</h2>
        <ul className="space-y-2">
          <li className="panel border-l-4 border-l-heart px-5 py-4 text-ink" data-testid="claim-acs">{t("hood.data.claim.acs", slotsAcs)}</li>
          <li className="panel px-5 py-4 text-ink-2">{t("hood.data.claim.abroad")}</li>
          <li className="panel px-5 py-4 text-ink-2">{t("hood.data.claim.device")}</li>
        </ul>
        <p className="text-sm"><Link href="/limits" className="font-medium text-heart hover:underline">{t("footer.limits")}</Link></p>
      </section>
    </div>
  );
}

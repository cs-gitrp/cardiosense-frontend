/** Every outside source CardioSense uses, what for, and its licence as stated on the source's own page (checked 23 Dec
 *  2026: PhysioNet pages for PTB-XL, Challenge 2021, MIT-BIH and INCART; the backend's dataset survey for SPH, Ningbo,
 *  CODE-test and Chongqing; the digitiser's repository). Where no licence could be found, it says so: never a guess. */
export type Licence = "CC BY 4.0" | "CC0" | "ODC-By 1.0" | "CC BY-SA 4.0";
export interface Source { id: string; name: string; where: string; use: string; licence: Licence | null; note?: string; url: string; kind: "data" | "software" }

export const ASKS: Record<Licence, string> = {
  "CC BY 4.0": "Credit the authors; any use allowed.",
  "CC0": "Nothing: given to the public domain. We credit them anyway.",
  "ODC-By 1.0": "Credit the source; any use allowed.",
  "CC BY-SA 4.0": "Credit the authors and share changes under the same licence.",
};

export const SOURCES: Source[] = [
  { id: "ptbxl", kind: "data", name: "PTB-XL 1.0.3", where: "Berlin, Germany", use: "Trains, tunes and tests the 12-lead models; the atlas's examples", licence: "CC BY 4.0", url: "https://doi.org/10.13026/kfzx-aw45" },
  { id: "challenge2021", kind: "data", name: "PhysioNet/CinC Challenge 2021 1.0.3", where: "Georgia (Atlanta, US), CPSC 2018, Chapman-Shaoxing and Ningbo (China)", use: "12-lead models tested on it, never trained", licence: "CC BY 4.0", url: "https://physionet.org/content/challenge-2021/" },
  { id: "sph", kind: "data", name: "SPH, Shandong Provincial Hospital", where: "Jinan, China", use: "12-lead models tested on it, never trained", licence: "CC0", url: "https://doi.org/10.6084/m9.figshare.c.5779802" },
  { id: "code_test", kind: "data", name: "CODE-test", where: "Minas Gerais, Brazil", use: "12-lead models tested on it, never trained", licence: "CC BY 4.0", url: "https://doi.org/10.5281/zenodo.3765780" },
  { id: "chongqing", kind: "data", name: "Chongqing ACS", where: "Chongqing, China", use: "Heart attacks confirmed by angiography: why we do not claim to find them", licence: "CC0", url: "https://doi.org/10.6084/m9.figshare.29925314" },
  { id: "mitbih", kind: "data", name: "MIT-BIH Arrhythmia Database 1.0.0", where: "Boston, US", use: "Trains and tests the watch strips' beat classifier", licence: "ODC-By 1.0", url: "https://physionet.org/content/mitdb/" },
  { id: "incart", kind: "data", name: "St Petersburg INCART 12-lead Arrhythmia Database 1.0.0", where: "St Petersburg, Russia", use: "Tests the beat classifier on lead I, the lead a watch records", licence: "ODC-By 1.0", url: "https://physionet.org/content/incartdb/" },
  { id: "image_db", kind: "data", name: "ECG-Image-Database (Reyna et al.)", where: "Renders of PTB-XL; printouts from Emory Healthcare (Atlanta, US); thermal paper from Akershus (Norway)", use: "Tests photo reading", licence: null, note: "Not stated in its paper, and we could not reach a page that states one.", url: "https://arxiv.org/abs/2409.16612" },
  { id: "digitiser", kind: "software", name: "Open-ECG-Digitizer, code and weights", where: "Akershus University Hospital, Norway", use: "Turns a photo of an ECG back into a signal", licence: "CC BY-SA 4.0", url: "https://github.com/Ahus-AIM/Open-ECG-Digitizer" },
];
export const sourceOf = (id: string) => SOURCES.find((s) => s.id === id);

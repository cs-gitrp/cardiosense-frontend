/** Published sources the findings library cites. Each finding names the ones its wording rests on. */
export const SOURCES = {
  "aha-2009-i": {
    title: "AHA/ACCF/HRS recommendations for the standardization and interpretation of the ECG, Part I: the ECG and its technology",
    ref: "Kligfield P et al. Circulation 2007;115:1306-24",
    url: "https://doi.org/10.1161/CIRCULATIONAHA.106.180200",
  },
  "aha-2009-iii": {
    title: "AHA/ACCF/HRS recommendations, Part III: intraventricular conduction disturbances",
    ref: "Surawicz B et al. Circulation 2009;119:e235-40",
    url: "https://doi.org/10.1161/CIRCULATIONAHA.108.191095",
  },
  "aha-2009-iv": {
    title: "AHA/ACCF/HRS recommendations, Part IV: the ST segment, T and U waves, and the QT interval",
    ref: "Rautaharju PM et al. Circulation 2009;119:e241-50",
    url: "https://doi.org/10.1161/CIRCULATIONAHA.108.191096",
  },
  "aha-2009-v": {
    title: "AHA/ACCF/HRS recommendations, Part V: ECG changes associated with cardiac chamber hypertrophy",
    ref: "Hancock EW et al. Circulation 2009;119:e251-61",
    url: "https://doi.org/10.1161/CIRCULATIONAHA.108.191097",
  },
  "aha-2009-vi": {
    title: "AHA/ACCF/HRS recommendations, Part VI: acute ischemia/infarction",
    ref: "Wagner GS et al. Circulation 2009;119:e262-70",
    url: "https://doi.org/10.1161/CIRCULATIONAHA.108.191098",
  },
  "aha-2007-ii": {
    title: "AHA/ACCF/HRS recommendations, Part II: electrocardiography diagnostic statement list",
    ref: "Mason JW et al. Circulation 2007;115:1325-32",
    url: "https://doi.org/10.1161/CIRCULATIONAHA.106.180201",
  },
  "uda-2018": {
    title: "Fourth universal definition of myocardial infarction (2018)",
    ref: "Thygesen K et al. Circulation 2018;138:e618-51",
    url: "https://doi.org/10.1161/CIR.0000000000000617",
  },
  "brady-2018": {
    title: "2018 ACC/AHA/HRS guideline on bradycardia and cardiac conduction delay",
    ref: "Kusumoto FM et al. Circulation 2019;140:e382-482",
    url: "https://doi.org/10.1161/CIR.0000000000000628",
  },
  "af-2023": {
    title: "2023 ACC/AHA/ACCP/HRS guideline for atrial fibrillation",
    ref: "Joglar JA et al. Circulation 2024;149:e1-156",
    url: "https://doi.org/10.1161/CIR.0000000000001193",
  },
  "svt-2015": {
    title: "2015 ACC/AHA/HRS guideline for adult supraventricular tachycardia",
    ref: "Page RL et al. Circulation 2016;133:e506-74",
    url: "https://doi.org/10.1161/CIR.0000000000000311",
  },
  "va-2017": {
    title: "2017 AHA/ACC/HRS guideline for ventricular arrhythmias and the prevention of sudden cardiac death",
    ref: "Al-Khatib SM et al. Circulation 2018;138:e272-391",
    url: "https://doi.org/10.1161/CIR.0000000000000549",
  },
  "ptbxl": {
    title: "PTB-XL, a large publicly available electrocardiography dataset (SCP-ECG statement definitions)",
    ref: "Wagner P et al. Scientific Data 2020;7:154",
    url: "https://doi.org/10.1038/s41597-020-0495-6",
  },
} as const;

export type SourceId = keyof typeof SOURCES;

// Numbers come from the results: ml/FINDINGS.md (15 Dec 2026, Chongqing ACS), PTB-XL's metadata (ages) and
// ml/results/photo_e2e_kaggle.json (18 Dec 2026, median Challenge SNR per kind of picture, 4 pages each).
export const LIMIT_FACTS = { stemi: "0.85", nstemi: "0.62", kids: "133", total: "21,799", pdf: "19.1", scan: "6.9", phone: "0.0" } as const;

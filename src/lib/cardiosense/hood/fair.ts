/** Each outside hospital beside home on the SAME findings (ml/results/external/external_macro.json): one 95% range for each
 *  average, from resampling whole ECGs, and the drop between them. Never compare a hospital with the 71-finding average. */
import data from "./data/external-macro.json";

export interface Score { auc: number; ci95: [number, number] }
export interface FairSite { n_answered: number; findings: string[]; there: Score; home: Score; drop: Score }
export const fair = data as unknown as { method: { n_boot: number }; sites: Record<string, FairSite> };

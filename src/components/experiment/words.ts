import type { Experiment, Profile } from "@/lib/keep/types";
import { nameOf } from "./cards";

/** "my" and "Your" for the person themselves, "Papa’s" for anyone else. */
export function whoseOf(p: Pick<Profile, "name" | "self"> | null | undefined, name: string): { my: string; your: string; Your: string } {
  if (!p || (p.self && p.name === "Me")) return { my: "my", your: "your", Your: "Your" };
  const s = `${name}’s`;
  return { my: s, your: s, Your: s };
}
export const questionOf = (e: Pick<Experiment, "measure" | "sides">, whose: string) => `Is ${whose} ${nameOf(e.measure)} different ${e.sides[0]} than ${e.sides[1]}?`;

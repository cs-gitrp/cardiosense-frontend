/** WORKBENCH, not a product page: every living-heart variant at five moments of one beat, on fixed textbook timings, for
 *  building and reviewing the drawings. Not linked from anywhere. */
import type { Metadata } from "next";
import HeartWorkbench from "./HeartWorkbench";
import { workbenchOnly } from "@/lib/workbench";

export const metadata: Metadata = { title: "Living heart workbench | CardioSense", robots: { index: false } };

export default function HeartWorkbenchPage() {
  workbenchOnly();
  return <HeartWorkbench />;
}

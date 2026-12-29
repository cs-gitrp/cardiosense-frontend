/** WORKBENCH, not a product page: every living-heart variant at five moments of one beat, on fixed textbook timings, for
 *  building and reviewing the drawings. Not linked from anywhere. */
import type { Metadata } from "next";
import HeartWorkbench from "./HeartWorkbench";

export const metadata: Metadata = { title: "Living heart workbench | CardioSense", robots: { index: false } };

export default function HeartWorkbenchPage() {
  return <HeartWorkbench />;
}

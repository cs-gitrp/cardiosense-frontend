import type { Metadata } from "next";
import { AgeBench } from "./AgeBench";
import { workbenchOnly } from "@/lib/workbench";

export const metadata: Metadata = { title: "Heart age workbench | CardioSense", robots: { index: false } };

/** Every state of the heart-age section on real API answers, for building and testing. Not linked from the site. */
export default function Page() {
  workbenchOnly();
  return <AgeBench />;
}

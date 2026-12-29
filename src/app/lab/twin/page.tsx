/** WORKBENCH, not a product page: every state of the normal twin with stored real API answers, for building and
 * checking the component. Not linked from anywhere; remove it once the twin is mounted in the reading page. */
import type { Metadata } from "next";
import TwinWorkbench from "./TwinWorkbench";
import { workbenchOnly } from "@/lib/workbench";

export const metadata: Metadata = { title: "Normal twin workbench | CardioSense", robots: { index: false } };

export default function TwinWorkbenchPage() {
  workbenchOnly();
  return <TwinWorkbench />;
}

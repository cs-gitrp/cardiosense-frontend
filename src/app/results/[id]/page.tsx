import type { Metadata } from "next";
import { PlannedScreen, TODAY } from "@/components/system/Planned";

export const metadata: Metadata = { title: "Old result | CardioSense", robots: { index: false } };

export default function OldResultPage() {
  return (
    <PlannedScreen
      title="Results from the old site are gone"
      what="This link points to a result from the previous version of CardioSense. Those results were not reliable, so they were not carried over. Readings are not saved yet (that comes with accounts, planned): read the ECG again for a current result."
      today={[TODAY.read, TODAY.evidence]}
    />
  );
}

import type { Metadata } from "next";
import { InsteadScreen, TODAY } from "@/components/system/Instead";

export const metadata: Metadata = { title: "Old result | CardioSense", robots: { index: false } };

export default function OldResultPage() {
  return (
    <InsteadScreen
      title="Results from the old site are gone."
      what="This link points to a result from the previous version of CardioSense. CardioSense reads ECGs with new models now, so old results were not carried over. Read the recording again, and keep the new reading on your own device."
      today={[TODAY.read, TODAY.keep, TODAY.evidence]}
    />
  );
}

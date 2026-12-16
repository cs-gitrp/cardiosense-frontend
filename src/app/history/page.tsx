import type { Metadata } from "next";
import { PlannedScreen, TODAY } from "@/components/system/Planned";

export const metadata: Metadata = { title: "History | CardioSense", robots: { index: false } };

export default function HistoryPage() {
  return (
    <PlannedScreen
      title="Saved readings are planned"
      what="A history of your readings needs accounts, which are planned for a later version. Today each reading is made in memory and not kept: save or print the page if you want a copy. Readings from the old version of this site are not carried over, because their results were not reliable."
      today={[TODAY.read, TODAY.evidence]}
    />
  );
}

import type { Metadata } from "next";
import { PlannedScreen, TODAY } from "@/components/system/Planned";

export const metadata: Metadata = { title: "My heart | CardioSense" };

export default function MyHeartPage() {
  return (
    <PlannedScreen
      title="Your heart over time is being built"
      what="Profiles for you and your family, every reading on a timeline, two ECGs compared side by side, and your watch recordings next to your clinic ECG. Readings will be kept on your own device unless you choose to sync them."
      today={[TODAY.read, TODAY.evidence]}
    />
  );
}

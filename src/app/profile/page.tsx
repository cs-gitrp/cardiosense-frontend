import type { Metadata } from "next";
import { PlannedScreen, TODAY } from "@/components/system/Planned";

export const metadata: Metadata = { title: "Profile | CardioSense", robots: { index: false } };

export default function ProfilePage() {
  return (
    <PlannedScreen
      title="Profiles are planned"
      what="Profiles come with accounts, which are planned for a later version. Everything works without one today."
      today={[TODAY.read, TODAY.lab, TODAY.evidence]}
    />
  );
}

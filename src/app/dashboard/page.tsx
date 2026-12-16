import type { Metadata } from "next";
import { PlannedScreen, TODAY } from "@/components/system/Planned";

export const metadata: Metadata = { title: "Dashboard | CardioSense", robots: { index: false } };

export default function DashboardPage() {
  return (
    <PlannedScreen
      title="A personal dashboard is planned"
      what="An overview of your own readings comes with accounts, planned for a later version. Everything else works today."
      today={[TODAY.read, TODAY.lab, TODAY.evidence]}
    />
  );
}

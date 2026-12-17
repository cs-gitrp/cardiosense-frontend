import type { Metadata } from "next";
import { Habits } from "@/components/learn/Habits";

export const metadata: Metadata = {
  title: "Everyday heart habits | Learn | CardioSense",
  description: "General habits that are good for every heart: movement, food, sleep, stress, tobacco, alcohol and knowing your numbers, each cited to WHO, ICMR or AHA.",
};

export default function HabitsPage() {
  return <Habits />;
}

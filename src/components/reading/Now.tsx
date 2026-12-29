"use client";
/** One quiet line beside every result, refused and calm ones above all: an ECG taken between attacks, or early in one, can
 *  look normal, so symptoms outrank whatever the page says. Fixed words, never chosen by a model. */
import { Phone } from "lucide-react";
import { useT } from "@/lib/i18n/useT";
import "./now.css";

export function Now() {
  const t = useT();
  return (
    <p className="now-line" data-testid="now">
      <Phone size={17} aria-hidden />
      <span>{t("reading.now.ask")} <a href="tel:112">{t("reading.now.call")}</a>{t("reading.now.rest")}</span>
    </p>
  );
}

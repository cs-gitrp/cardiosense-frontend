"use client";
/** One quiet line beside every result, refused and calm ones above all: an ECG taken between attacks, or early in one, can
 *  look normal, so symptoms outrank whatever the page says. Fixed words, never chosen by a model. */
import { Phone } from "lucide-react";
import { useT } from "@/lib/i18n/useT";
import "./now.css";

/** Where the two statements come from: symptoms mean an emergency call, and a normal ECG doesn't rule a heart attack out. */
const SOURCES = [
  ["NHS", "https://www.nhs.uk/conditions/heart-attack/", "NHS: heart attack"],
  ["AFP 2005", "https://www.aafp.org/pubs/afp/issues/2005/0701/p119.html", "American Family Physician 2005: a normal ECG does not rule out acute coronary syndrome"],
] as const;

export function Now() {
  const t = useT();
  return (
    <p className="now-line" data-testid="now">
      <Phone size={17} aria-hidden />
      <span>{t("reading.now.ask")} <a href="tel:112">{t("reading.now.call")}</a>{t("reading.now.rest")} <small>({SOURCES.map(([s, href, title], i) => <span key={s}>{i > 0 && ", "}<a href={href} title={title} target="_blank" rel="noopener noreferrer">{s}</a></span>)})</small></span>
    </p>
  );
}

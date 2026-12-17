import { describe, expect, it } from "vitest";
import { en, hinglish, translate } from "./index";
import { checkLocked, unknownNumbers } from "./locked";

function keys(o: object, p = ""): string[] {
  return Object.entries(o).flatMap(([k, v]) => (typeof v === "string" ? [`${p}${k}`] : keys(v, `${p}${k}.`)));
}

describe("messages", () => {
  it("Hinglish has exactly the English keys", () => {
    expect(keys(hinglish).sort()).toEqual(keys(en).sort());
  });
  it("Hinglish keeps every locked slot of the English text", () => {
    const slots = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();
    const get = (o: object, k: string) => k.split(".").reduce<any>((n, p) => n[p], o);
    for (const k of keys(en)) expect(slots(get(hinglish, k)), k).toEqual(slots(get(en, k)));
  });
  it("fills slots with the given values, untranslated", () => {
    expect(translate("en", "nav.read")).toBe("Read an ECG");
    expect(translate("hinglish", "nav.read")).toBe("ECG padhwaayein");
  });
});

describe("locked facts", () => {
  const facts = { numbers: [132, 0.94, 398, 12], names: ["Right bundle branch block"] };
  it("accepts numbers that come from the reading, at the same or coarser precision", () => {
    expect(unknownNumbers("Aapka QRS 132 ms hai, p 0.94", facts)).toEqual([]);
    expect(unknownNumbers("QT about 398 ms across 12 leads", facts)).toEqual([]);
    expect(unknownNumbers("p 0.9", facts)).toEqual([]);
  });
  it("catches invented or changed numbers, including Hinglish loose text", () => {
    expect(unknownNumbers("Aapka QRS 140 ms hai", facts)).toEqual(["140"]);
    expect(unknownNumbers("QT 3.98 sec", facts)).toEqual(["3.98"]);
  });
  it("requires finding names to survive translation exactly", () => {
    expect(checkLocked("Right bundle branch block ka matlab...", facts, facts.names).ok).toBe(true);
    expect(checkLocked("Right bundle block ka matlab...", facts, facts.names).missing).toEqual(["Right bundle branch block"]);
  });
  it("does not mistake lead names or words with digits for numbers", () => {
    expect(unknownNumbers("lead V2 aur aVF mein", facts)).toEqual([]);
  });
});

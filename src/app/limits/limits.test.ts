import { describe, expect, it } from "vitest";
import { labEn, labHinglish } from "@/lib/i18n/rooms/lab";
import { translate } from "@/lib/i18n";
import { LIMIT_FACTS } from "./facts";

const IDS = Object.keys(labEn.limits.items) as (keyof typeof labEn.limits.items)[];

describe("what CardioSense won't do", () => {
  it("has a title, what it means and why, for every limit, in both languages", () => {
    expect(IDS.length).toBe(8);
    for (const id of IDS) for (const part of ["title", "body", "why"] as const) {
      expect(labEn.limits.items[id][part], `${id}.${part}`).toBeTruthy();
      expect(labHinglish.limits.items[id][part], `${id}.${part}`).toBeTruthy();
    }
  });
  it("fills every number from the recorded facts, in both languages", () => {
    for (const lang of ["en", "hinglish"] as const) {
      for (const id of IDS) {
        const why = translate(lang, `limits.items.${id}.why` as never, LIMIT_FACTS);
        expect(why, `${lang} ${id}`).not.toMatch(/\{\w+\}/);
      }
      expect(translate(lang, "limits.items.alarm.why" as never, LIMIT_FACTS)).toMatch(/0\.85.*0\.62/);
      expect(translate(lang, "limits.items.children.why" as never, LIMIT_FACTS)).toMatch(/133/);
      expect(translate(lang, "limits.items.photos.why" as never, LIMIT_FACTS)).toMatch(/19\.1.*6\.9.*0\.0/);
    }
  });
  it("tells the truth about photos: read, but phone photos poorly (no longer 'not yet')", () => {
    expect(labEn.limits.items.photos.title).not.toMatch(/not yet/i);
    expect(labEn.limits.items.photos.body).toMatch(/phone photos still poorly/);
    expect(LIMIT_FACTS.phone).toBe("0.0");
  });
  it("sends people to emergency help, never to an app, for chest pain", () => {
    expect(labEn.limits.items.alarm.body).toMatch(/112/);
    expect(labHinglish.limits.items.alarm.body).toMatch(/112/);
  });
});

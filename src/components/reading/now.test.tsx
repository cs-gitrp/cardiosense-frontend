import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import crbbb from "@/lib/cardiosense/fixtures/crbbb_criteria.json";
import light from "@/lib/cardiosense/fixtures/light.json";
import norm from "@/lib/cardiosense/fixtures/norm.json";
import photo from "@/lib/cardiosense/fixtures/photo_1avb.json";
import refused from "@/lib/cardiosense/fixtures/refused.json";
import type { Analysis } from "@/lib/cardiosense/types";
import { PrefsProvider } from "@/lib/prefs/PrefsProvider";
import { PhotoRefusalPanel } from "@/components/photo/PhotoRefusalPanel";
import { Opening } from "./Opening";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const as = (x: unknown) => x as Analysis;
const ui = (el: React.ReactElement, lens: "me" | "learner" | "clinician" = "me") => render(<PrefsProvider initial={{ theme: "light", lens, lang: "en" }}>{el}</PrefsProvider>);
const nothing = as({ ...norm, diagnosis: { ...norm.diagnosis, statements: norm.diagnosis.statements.map((s) => ({ ...s, call: "can't tell" })) } });
const unread = as({ ...norm, diagnosis: { ...norm.diagnosis, status: "unavailable", statements: [] } });

const expectLine = () => {
  const p = screen.getByTestId("now");
  expect(p.textContent).toBe("Chest pain, trouble breathing or fainting now? Call 112, whatever this page says. An ECG can look normal during a heart attack. (NHS, AFP 2005)");
  expect(within(p).getByRole("link", { name: "Call 112" }).getAttribute("href")).toBe("tel:112");
};

describe("symptoms outrank the page", () => {
  it.each([["a normal reading", as(norm)], ["a serious one", as(crbbb)], ["the light model", as(light)], ["a photo", as(photo)], ["a refused recording", as(refused)], ["nothing likely", nothing], ["no model answered", unread]])("%s says it, in every lens", (_, a) => {
    for (const lens of ["me", "learner", "clinician"] as const) {
      ui(<Opening a={a} title="A recording" />, lens);
      expectLine();
      cleanup();
    }
  });
  it("comes before the counts, right after the answer", () => {
    ui(<Opening a={nothing} title="A recording" />);
    expect(screen.getByText("Nothing stood out.")).toBeTruthy();
    const counts = document.querySelector(".rd-counts")!;
    expect(screen.getByTestId("now").compareDocumentPosition(counts) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
  it("a photo we couldn't read says it too", () => {
    ui(<PhotoRefusalPanel r={{ code: "not_ecg", said: "", layouts: [] } as never} onAnother={() => {}} />);
    expectLine();
  });
});

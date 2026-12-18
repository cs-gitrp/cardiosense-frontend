import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { PrefsProvider } from "@/lib/prefs/PrefsProvider";
import type { Lang, Lens } from "@/lib/prefs/prefs";
import research from "@/lib/cardiosense/hood/data/research.json";
import external from "@/lib/cardiosense/hood/data/external.json";
import ptbxl from "@/lib/cardiosense/hood/data/ptbxl.json";
import { ENTRIES } from "@/lib/cardiosense/hood/research";
import { IMAGE_DB } from "@/lib/cardiosense/hood/datasets";
import { inventedNumbers, pageText } from "@/lib/cardiosense/hood/testFacts";
import Research from "./Research";
import DataMap, { SITES } from "../data/DataMap";

afterEach(cleanup);
const ui = (el: React.ReactElement, lens: Lens = "me", lang: Lang = "en") =>
  render(<PrefsProvider initial={{ theme: "light", lens, lang }}>{el}</PrefsProvider>);

describe("/research", () => {
  it("every experiment as a card with its rule date, status and result, failures included", () => {
    ui(<Research />);
    expect(screen.getAllByRole("article")).toHaveLength(6);
    expect(screen.getByText("Did not work")).toBeTruthy();
    expect(screen.getByText("Not adopted")).toBeTruthy();
    expect(screen.getByText("In progress")).toBeTruthy();
    expect(screen.getAllByText(/^Rule written \d+ Dec 2026$/)).toHaveLength(6);
    expect(screen.getByText(/Confidence alone: 0.0142/)).toBeTruthy();
  });
  it("renders every FINDINGS entry and the protocol at build time", () => {
    ui(<Research />);
    const log = screen.getByTestId("log");
    expect(log.querySelectorAll("details")).toHaveLength(ENTRIES.length + 1);
    expect(log.textContent).toContain("Paper 1 pilot protocol");
    expect(log.textContent).toContain("Claim that would justify the paper");
  });
  it("no invented numbers: everything traces to FINDINGS or the protocol", () => {
    const { container } = ui(<Research />, "clinician");
    expect(inventedNumbers(pageText(container), research)).toEqual([]);
  });
  it("Hinglish", () => {
    ui(<Research />, "me", "hinglish");
    expect(screen.getByText("Kaam nahi aaya")).toBeTruthy();
    expect(screen.getByText(/Sirf confidence: 0.0142/)).toBeTruthy();
  });
});

describe("/data", () => {
  it("where the models learned, with PTB-XL's facts", () => {
    ui(<DataMap />);
    expect(screen.getByText(/21,799 ECGs from 18,869 people, recorded 1984 to 2001/)).toBeTruthy();
    expect(screen.getByRole("img", { name: /World map/ })).toBeTruthy();
  });
  it("every external test with its number, its difference from Germany, and what must not be claimed", () => {
    const { container } = ui(<DataMap />, "clinician");
    const text = pageText(container);
    expect(screen.getAllByRole("row")).toHaveLength(SITES.filter((s) => s.kind === "tested").length + 1);
    expect(text).toContain("0.875");
    expect(text).toContain("−0.063");
    expect(screen.getByTestId("claim-acs").textContent).toContain("STEMI at 0.85 and NSTEMI at 0.62");
    // the differences are computed on the page from two snapshot numbers
    const drops = Object.values(external.served).map((d) => d.macro_auc_answered - external.ptbxl_fold10.macro_auc);
    expect(inventedNumbers(text, external, ptbxl, IMAGE_DB, drops, SITES.map((_, i) => i + 1))).toEqual([]);
  });
  it("Hinglish", () => {
    ui(<DataMap />, "me", "hinglish");
    expect(screen.getByText("Hum kya daava nahi kar sakte")).toBeTruthy();
  });
});

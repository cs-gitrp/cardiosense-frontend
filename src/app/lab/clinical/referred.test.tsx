import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import R from "@/lib/cardiosense/fixtures/referred.json";
import card from "@/lib/cardiosense/fixtures/card.json";
import { PrefsProvider } from "@/lib/prefs/PrefsProvider";
import ClinicalLab from "./ClinicalLab";

const predict = vi.fn();
vi.mock("@/lib/cardiosense/client", async (orig) => ({
  ...(await orig<typeof import("@/lib/cardiosense/client")>()),
  getClinicalForm: () => Promise.resolve(R.form),
  getClinicalCard: () => Promise.resolve(card),
  predictClinical: (...a: unknown[]) => predict(...a),
}));
const open = async () => { render(<PrefsProvider initial={{ theme: "light", lens: "me", lang: "en" }}><ClinicalLab /></PrefsProvider>); return within(await screen.findByRole("radiogroup", { name: /sent you for an angiogram/ })); };
const answer = () => {
  fireEvent.change(screen.getByLabelText("Age"), { target: { value: "58" } });
  for (const n of ["Male", "Typical angina"]) fireEvent.click(screen.getByRole("radio", { name: n }));
};
beforeEach(() => { predict.mockReset(); });
afterEach(cleanup);

describe("who the score can speak about", () => {
  it("someone not sent for an angiogram gets no number, the reason, the 112 advice and a way on, without filling in the rest", async () => {
    const q = await open();
    expect(screen.getByLabelText("Age")).toBeTruthy();
    fireEvent.click(q.getByRole("radio", { name: "No" }));
    const panel = screen.getByTestId("not-for-you");
    expect(panel.textContent).toMatch(/can’t speak for you/);
    expect(panel.textContent).not.toMatch(/\d+%/);
    expect(within(panel).getByText("The people it learned from: 55 in every 100 had a narrowed heart artery.")).toBeTruthy();
    expect(within(panel).getByRole("link", { name: "112" }).getAttribute("href")).toBe("tel:112");
    expect(within(panel).getByRole("link", { name: "Read an ECG" }).getAttribute("href")).toBe("/read");
    expect(screen.queryByLabelText("Age")).toBeNull();
    expect(screen.queryByRole("button", { name: "Score" })).toBeNull();
    expect(predict).not.toHaveBeenCalled();
    fireEvent.click(q.getByRole("radio", { name: "Yes" }));  // changing the answer brings the questions back
    expect(screen.getByLabelText("Age")).toBeTruthy();
  });
  it("must be answered before anything is scored", async () => {
    await open(); answer();
    fireEvent.click(screen.getByRole("button", { name: "Score" }));
    expect(await screen.findByText("Needed for the score.")).toBeTruthy();
    expect(predict).not.toHaveBeenCalled();
  });
  it("chest pain advice comes above the number, and 'what if' never offers the first question", async () => {
    predict.mockResolvedValue(R.pain);
    const q = await open();
    fireEvent.click(q.getByRole("radio", { name: "Yes" })); answer();
    fireEvent.click(screen.getByRole("button", { name: "Score" }));
    const care = await screen.findByTestId("care"), n = screen.getByText("63%");
    expect(care.compareDocumentPosition(n) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(care).getByRole("link", { name: "NHS: angina" })).toBeTruthy();
    expect(predict.mock.calls[0][0]).toMatchObject({ referred: "yes", age: 58, sex: "male", chest_pain: "typical angina" });
    expect(document.querySelector(".rk-if")!.textContent).not.toMatch(/angiogram/);
  });
  it("a server that gives no number shows its reason, never NaN", async () => {
    predict.mockResolvedValue(R.no);
    const q = await open();
    fireEvent.click(q.getByRole("radio", { name: "Yes" })); answer();
    fireEvent.click(screen.getByRole("button", { name: "Score" }));
    await waitFor(() => expect(screen.getByTestId("not-for-you").textContent).toMatch(/more than half of them had heart disease/));
    expect(document.body.textContent).not.toMatch(/NaN|null/);
  });
});

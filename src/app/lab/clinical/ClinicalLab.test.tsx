import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import form from "@/lib/cardiosense/fixtures/form.json";
import prediction from "@/lib/cardiosense/fixtures/prediction.json";
import card from "@/lib/cardiosense/fixtures/card.json";
import { PrefsProvider } from "@/lib/prefs/PrefsProvider";
import type { Lang, Lens } from "@/lib/prefs/prefs";
import ClinicalLab from "./ClinicalLab";

const predict = vi.fn();
vi.mock("@/lib/cardiosense/client", async (orig) => ({
  ...(await orig<typeof import("@/lib/cardiosense/client")>()),
  getClinicalForm: () => Promise.resolve(form),
  getClinicalCard: () => Promise.resolve(card),
  predictClinical: (...a: unknown[]) => predict(...a),
}));

function renderIn(lens: Lens, lang: Lang = "en") {
  return render(<PrefsProvider initial={{ theme: "light", lens, lang }}><ClinicalLab /></PrefsProvider>);
}
async function fillAndScore() {
  fireEvent.change(await screen.findByLabelText(/^(Age|Umar)/), { target: { value: "58" } });
  for (const name of [/^(Male|Purush)$/, /^Asymptomatic/]) fireEvent.click(screen.getByRole("radio", { name }));
  fireEvent.click(screen.getByRole("button", { name: /^(Score|Score karein)$/ }));
}

beforeEach(() => { predict.mockReset(); predict.mockResolvedValue(prediction); });
afterEach(cleanup);

describe("Clinical Risk Lab", () => {
  it("uses designed choices, never a browser dropdown", async () => {
    renderIn("me");
    await screen.findByLabelText("Age");
    expect(document.querySelector("select")).toBeNull();
    expect(screen.getAllByRole("radio").length).toBeGreaterThanOrEqual(8);
  });

  it("Me: says the result as people in a hundred, and sends the server's own labels", async () => {
    renderIn("me");
    await fillAndScore();
    expect(await screen.findByText(/About 93 in 100 people like this/)).toBeTruthy();
    expect(predict.mock.calls[0][0]).toMatchObject({ age: 58, sex: "male", chest_pain: "asymptomatic" });
    expect(screen.queryByText(/log-odds/)).toBeNull();
  });

  it("Clinician: shows the cut-off, log-odds per factor and the model card open", async () => {
    renderIn("clinician");
    await fillAndScore();
    await screen.findAllByText(/log-odds/);
    expect(screen.getByText(/cut-off/)).toBeTruthy();
    expect((document.querySelector("details") as HTMLDetailsElement).open).toBe(true);
  });

  it("Hinglish: labels and options switch, the values sent do not", async () => {
    renderIn("me", "hinglish");
    await fillAndScore();
    expect(screen.getByText("Seene ke dard ka type")).toBeTruthy();
    expect(predict.mock.calls[0][0]).toMatchObject({ sex: "male", chest_pain: "asymptomatic" });
  });

  it("what if: changing one answer scores again and shows was and now", async () => {
    renderIn("learner");
    await fillAndScore();
    await screen.findByText("What if…");
    predict.mockResolvedValueOnce({ ...prediction, probability: 0.61 });
    const female = screen.getAllByRole("radio", { name: "Female" }).at(-1)!;
    fireEvent.click(female);
    await waitFor(() => expect(predict).toHaveBeenCalledTimes(2), { timeout: 2000 });
    expect(predict.mock.calls[1][0]).toMatchObject({ sex: "female" });
    expect(await screen.findByText("now 61%")).toBeTruthy();
    expect(screen.getByText("was 93%")).toBeTruthy();
  });
});

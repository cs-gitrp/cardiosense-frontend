import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const list = { privacy: "", formats: [
  { source: "wfdb", name: "WFDB", extensions: [".hea"], group: "general", how: "", checked_on: { kind: "public_records", detail: "PTB-XL and the PhysioNet challenge databases." } },
  { source: "muse-xml", name: "GE MUSE XML", extensions: [".xml"], group: "hospital", how: "", checked_on: { kind: "vendor_files", detail: "Test exports of one recording from MUSE 9 and a MAC 55 machine." }, limits: ["Only the 12-lead rhythm block is read."] },
] };

it("reminds you to compare the heart rate for a file type read from few examples, and says nothing for the common one", async () => {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify(list)));
  vi.stubGlobal("fetch", fetchMock);
  const { CheckFile, Formats } = await import("./Formats");
  const { rerender } = render(<CheckFile source="muse-xml" />);
  await waitFor(() => expect(screen.getByTestId("check-file").textContent).toContain("The heart rate here should match the one your machine gave. If it doesn’t, don’t use this reading."));
  expect(screen.getByText("Only the 12-lead rhythm block is read.")).toBeTruthy();
  rerender(<CheckFile source="wfdb" />);
  await waitFor(() => expect(screen.queryByTestId("check-file")).toBeNull());
  expect(fetchMock).toHaveBeenCalledTimes(1);          // fetched once, shared
  cleanup();
  render(<Formats />);
  await screen.findByRole("heading", { name: "Every file it opens" });
  expect(screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual(["From a hospital or clinic", "From a research set or your own code"]);
  expect(document.body.textContent).not.toMatch(/tried on|MAC 55|made ourselves/i);
});

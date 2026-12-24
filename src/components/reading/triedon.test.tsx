import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const list = { privacy: "", formats: [
  { source: "wfdb", name: "WFDB", extensions: [".hea"], group: "general", how: "", checked_on: { kind: "public_records", detail: "PTB-XL and the PhysioNet challenge databases." } },
  { source: "muse-xml", name: "GE MUSE XML", extensions: [".xml"], group: "hospital", how: "", checked_on: { kind: "vendor_files", detail: "Test exports of one recording from MUSE 9 and a MAC 55 machine." }, limits: ["Only the 12-lead rhythm block is read."] },
] };

it("says on the reading how well its own file type was tested, and nothing for one tried on thousands of records", async () => {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify(list)));
  vi.stubGlobal("fetch", fetchMock);
  const { TriedOn } = await import("./Formats");
  const { rerender } = render(<TriedOn source="muse-xml" />);
  await waitFor(() => expect(screen.getByTestId("tried-on").textContent).toContain("files from real machines. Test exports of one recording from MUSE 9 and a MAC 55 machine."));
  expect(screen.getByText("Only the 12-lead rhythm block is read.")).toBeTruthy();
  rerender(<TriedOn source="wfdb" />);
  await waitFor(() => expect(screen.queryByTestId("tried-on")).toBeNull());
  expect(fetchMock).toHaveBeenCalledTimes(1);          // fetched once, shared
});

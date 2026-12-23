import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import external from "@/lib/cardiosense/hood/data/external.json";
import { modelTestFor } from "@/lib/cardiosense/findings/atlas";
import { AbroadGrid, DROP, clearDrop } from "./AbroadGrid";

afterEach(cleanup);
type S = Record<string, { statements: Record<string, { n_pos: number; auc: number; ci95: [number, number] }> }>;
const served = external.served as unknown as S;

it("has a row for every finding scored abroad, a column per hospital, and nothing invented", () => {
  render(<AbroadGrid />);
  const codes = new Set(Object.values(served).flatMap((d) => Object.keys(d.statements)));
  const table = screen.getByRole("region", { name: /Each finding at home and at each hospital abroad/ });
  expect(within(table).getAllByRole("row").length).toBe(1 + codes.size);   // head and findings (the axis row is hidden from assistive tech)
  expect(within(table).getAllByRole("columnheader").length).toBe(2 + Object.keys(served).length);
  // the georgia AFIB cell reads exactly what the results file says
  const a = served.georgia_us.statements.AFIB;
  expect(document.body.textContent).toContain(`${a.auc.toFixed(2)}, 95% interval ${a.ci95[0].toFixed(2)} to ${a.ci95[1].toFixed(2)}, ${a.n_pos} ECGs`);
});

it("counts a clear drop only when the whole interval sits below home, and says how many", () => {
  const home = { auc: 0.95, lo: 0.94, hi: 0.96, n: 100 };
  expect(clearDrop(home, { auc: 0.89, lo: 0.87, hi: 0.93, n: 50 })).toBe(true);
  expect(clearDrop(home, { auc: 0.92, lo: 0.91, hi: 0.93, n: 50 })).toBe(false);   // below, but by less than DROP
  expect(clearDrop(home, { auc: 0.9, lo: 0.8, hi: 0.97, n: 50 })).toBe(false);
  let n = 0, cells = 0;
  for (const d of Object.values(served)) for (const [code, v] of Object.entries(d.statements)) {
    cells++;
    const m = modelTestFor(code);
    if (m && v.ci95[1] != null && v.ci95[1] < m.auc && m.auc - v.auc > DROP) n++;
  }
  render(<AbroadGrid />);
  expect(document.body.textContent).toContain(`${n} of ${cells} results fell by more than ${DROP} with the whole interval below home`);
});

it("sorts by the biggest drop or A to Z, and switches to a table of every number", () => {
  render(<AbroadGrid />);
  const first = () => within(screen.getByRole("region", { name: /Each finding/ })).getAllByRole("rowheader")[0].textContent;
  const byDrop = first();
  fireEvent.click(screen.getByRole("radio", { name: "A to Z" }));
  expect(first()).not.toBe(byDrop);
  fireEvent.click(screen.getByRole("button", { name: "Show as a table" }));
  const a = served.georgia_us.statements.AFIB;
  expect(document.body.textContent).toContain(`${a.ci95[0].toFixed(2)}–${a.ci95[1].toFixed(2)} · ${a.n_pos}`);
});

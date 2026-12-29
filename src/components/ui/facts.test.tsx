import { render, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { facts } from "./facts";

const T = ({ more = false }: { more?: boolean }) => (
  <div ref={facts} data-stack className="tbl"><table>
    <thead><tr><th>Finding</th><th>AUC<small>95% CI</small></th><th>Found</th><th><span className="sr-only">Misreads</span></th></tr></thead>
    <tbody>
      <tr><th scope="row">AFIB</th><td>0.99</td><td>86%</td><td><a href="#a">Misreads</a></td></tr>
      <tr><th scope="row">Rare</th><td colSpan={2}>too few</td><td>–</td></tr>
      {more && <tr><th scope="row">PVC</th><td>0.98</td><td>90%</td><td>–</td></tr>}
    </tbody>
  </table></div>
);
const said = (c: HTMLElement) => Array.from(c.querySelectorAll("tbody tr")).map((r) => Array.from(r.querySelectorAll("td")).map((d) => d.getAttribute("data-l")));

describe("facts", () => {
  it("names each cell by its column, also in rows that come later", async () => {
    const { container, rerender } = render(<T />);
    expect(said(container)).toEqual([["AUC", "Found", null], [null, "Misreads"]]);
    rerender(<T more />);
    await waitFor(() => expect(said(container)[2]).toEqual(["AUC", "Found", "Misreads"]));
  });
});

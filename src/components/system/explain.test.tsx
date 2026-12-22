import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { Explain } from "./Explain";

afterEach(cleanup);

it("marks the first mention of each term only, and never a term hidden inside a word", () => {
  render(<p><Explain>{"A wide QRS and a long PR interval; the QRS again, a QTc of 470 ms, and an approach."}</Explain></p>);
  const terms = screen.getAllByRole("button").map((b) => b.textContent);
  expect(terms).toEqual(["QRS", "PR interval", "QTc"]);
});

it("opens the shared meaning and closes with Escape, back to the word", () => {
  render(<p><Explain>{"The QRS is wide."}</Explain></p>);
  const b = screen.getByRole("button", { name: "QRS" });
  fireEvent.click(b);
  expect(screen.getByRole("note").textContent).toMatch(/tall main spike/);
  fireEvent.keyDown(document, { key: "Escape" });
  expect(screen.queryByRole("note")).toBeNull();
  expect(document.activeElement).toBe(b);
});

it("leaves text without terms exactly as it was", () => {
  const { container } = render(<p><Explain>{"Nothing to explain here."}</Explain></p>);
  expect(container.textContent).toBe("Nothing to explain here.");
  expect(screen.queryByRole("button")).toBeNull();
});

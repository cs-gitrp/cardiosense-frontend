import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { Working } from "./States";

afterEach(cleanup);

it("is the page's heading when the wait is the whole page, and a plain line inside one", () => {
  render(<Working page label="Opening My heart" />);
  expect(screen.getByRole("heading", { level: 1, name: "Opening My heart" })).toBeTruthy();
  cleanup();
  render(<Working label="Loading the gallery" />);
  expect(screen.queryByRole("heading")).toBeNull();
  expect(screen.getByRole("status").textContent).toContain("Loading the gallery");
});

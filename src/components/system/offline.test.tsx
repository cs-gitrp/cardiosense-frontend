import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { Offline } from "./Offline";

afterEach(cleanup);

it("says what still works when the connection drops, and when it is back", () => {
  vi.useFakeTimers();
  render(<Offline />);
  expect(screen.queryByRole("status")).toBeNull();
  act(() => { window.dispatchEvent(new Event("offline")); });
  expect(screen.getByRole("status").textContent).toMatch(/Saved readings, the atlas and the playground still work/);
  act(() => { window.dispatchEvent(new Event("online")); });
  expect(screen.getByRole("status").textContent).toBe("Back online.");
  act(() => { vi.advanceTimersByTime(4000); });
  expect(screen.queryByRole("status")).toBeNull();
  vi.useRealTimers();
});

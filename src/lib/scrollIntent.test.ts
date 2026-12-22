import { expect, it } from "vitest";
import { scrollIntent } from "./scrollIntent";

it("follows a real scroll, and ignores jitter and the page changing height", () => {
  const at = { y: 1000, h: 9000 }, dir = scrollIntent(16, () => ({ ...at }));
  at.y += 10; expect(dir()).toBe(0);
  at.y += 10; expect(dir()).toBe(1);
  at.y -= 8; expect(dir()).toBe(0);          // a nudge back is not a decision
  at.y += 30; expect(dir()).toBe(1);
  at.y -= 40; at.h -= 40; expect(dir()).toBe(1);   // the page shrank under the reader
  at.y -= 20; expect(dir()).toBe(-1);
});

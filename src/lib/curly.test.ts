import { describe, expect, it } from "vitest";
import { curly } from "./curly";

describe("curly", () => {
  it("typesets apostrophes and quotes, and leaves numbers and code alone", () => {
    expect(curly(`the Risk Lab's "can't tell", the hospitals' ECGs`)).toBe("the Risk Lab’s “can’t tell”, the hospitals’ ECGs");
    expect(curly("STEMI at 0.85, V1-V3 (n = 40)")).toBe("STEMI at 0.85, V1-V3 (n = 40)");
    expect(curly('a 6" screen')).toBe('a 6" screen');
  });
});

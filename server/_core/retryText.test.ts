import { describe, expect, it } from "vitest";
import { waitMinutes } from "./retryText";

describe("waitMinutes", () => {
  it("says 1 minute, not 1 minutes", () => {
    expect(waitMinutes(1)).toBe("1 minute");
    expect(waitMinutes(60000)).toBe("1 minute");
    expect(waitMinutes(0)).toBe("1 minute");
  });
  it("rounds up and pluralises", () => {
    expect(waitMinutes(60001)).toBe("2 minutes");
    expect(waitMinutes(15 * 60000)).toBe("15 minutes");
  });
});

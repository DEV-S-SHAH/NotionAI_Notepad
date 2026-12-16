import { describe, it, expect } from "vitest";
import { localStamp, noteTitle } from "./noteTitle";

describe("noteTitle", () => {
  it("shows a real title without its padding", () => {
    expect(noteTitle("  Plan ")).toBe("Plan");
  });

  it("names an empty or whitespace-only title", () => {
    expect(noteTitle("")).toBe("Untitled");
    expect(noteTitle("   \t")).toBe("Untitled");
    expect(noteTitle(" ", "Untitled Note")).toBe("Untitled Note");
    expect(noteTitle(null)).toBe("Untitled");
  });
});

describe("localStamp", () => {
  it("reads the clock of the zone it runs in, not UTC", () => {
    const at = new Date(2026, 8, 15, 14, 30).getTime();
    expect(localStamp(at)).toBe("2026-09-15 14:30");
  });
});

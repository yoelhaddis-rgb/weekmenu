import { describe, expect, it } from "vitest";
import { addDays, daysBetween, isFriday } from "./dates";

describe("daysBetween", () => {
  it("telt hele dagen tussen twee ISO-data", () => {
    expect(daysBetween("2026-09-01", "2026-09-29")).toBe(28);
    expect(daysBetween("2026-10-04", "2026-10-04")).toBe(0);
    expect(daysBetween("2026-10-04", "2026-10-01")).toBe(-3);
  });

  it("weigert datums in een ander formaat dan YYYY-MM-DD", () => {
    for (const bad of ["2026-9-1", "2026-09-01T10:00:00Z", "garbage", ""]) {
      expect(() => daysBetween(bad, "2026-10-04"), bad).toThrow("datum");
    }
  });

  it("weigert een datum die niet bestaat", () => {
    expect(() => daysBetween("2026-02-30", "2026-10-04")).toThrow("datum");
  });
});

describe("addDays", () => {
  it("telt dagen op bij een ISO-datum, ook over maandgrenzen", () => {
    expect(addDays("2026-10-09", 6)).toBe("2026-10-15");
    expect(addDays("2026-10-30", 3)).toBe("2026-11-02");
    expect(addDays("2026-10-09", -9)).toBe("2026-09-30");
  });

  it("weigert een ongeldige datum", () => {
    expect(() => addDays("2026-9-1", 1)).toThrow("datum");
  });
});

describe("isFriday", () => {
  it("herkent een vrijdag", () => {
    expect(isFriday("2026-10-09")).toBe(true);
    expect(isFriday("2026-10-10")).toBe(false);
  });
});

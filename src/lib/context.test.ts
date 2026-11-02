import { describe, expect, it } from "vitest";
import { loadContext, todayInAmsterdam } from "./context";
import { loadRecipes, snapshotInfo } from "./data";

describe("todayInAmsterdam", () => {
  it("geeft de datum in Amsterdam, niet in UTC, rond middernacht in de zomertijd", () => {
    expect(todayInAmsterdam(new Date("2026-10-09T22:30:00Z"))).toBe("2026-10-10");
    expect(todayInAmsterdam(new Date("2026-10-09T10:00:00Z"))).toBe("2026-10-09");
  });

  it("houdt rekening met de wintertijd", () => {
    expect(todayInAmsterdam(new Date("2026-12-09T23:30:00Z"))).toBe("2026-12-10");
    expect(todayInAmsterdam(new Date("2026-12-09T22:30:00Z"))).toBe("2026-12-09");
  });
});

describe("loadContext", () => {
  it("bouwt de context uit de data, met de snapshotdatum uit dezelfde bron als de prijzen", () => {
    const ctx = loadContext("2026-10-09");

    expect(ctx.today).toBe("2026-10-09");
    expect(ctx.snapshotDate).toBe(snapshotInfo().datum);
    expect(ctx.recipes).toEqual(loadRecipes());
    expect(Object.keys(ctx.catalog.ingredients)).toHaveLength(63);
    expect(ctx.reference.portiesPerBox).toBe(6);
  });

  it("laat verlopen bonussen vallen op basis van de opgegeven datum", () => {
    const anyBonus = Object.values(loadContext("2999-01-01").catalog.products)
      .flat()
      .some((p) => p.bonusPrice !== undefined);

    expect(anyBonus).toBe(false);
  });
});

describe("loadContext zonder datum", () => {
  it("gebruikt de datum in Amsterdam als standaard", () => {
    const before = todayInAmsterdam();
    const ctx = loadContext();
    const after = todayInAmsterdam();

    expect([before, after]).toContain(ctx.today);
  });
});

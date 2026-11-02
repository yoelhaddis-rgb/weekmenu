import { describe, expect, it } from "vitest";
import { computeSavings } from "./savings";

const base = {
  referencePerPortion: 7.58,
  referenceDate: "2026-09-29",
  basketCost: 16.5,
  portions: 6,
  today: "2026-10-09",
};

describe("computeSavings", () => {
  it("rekent de besparing per portie en in procenten uit", () => {
    const savings = computeSavings(base)!;

    expect(savings.basketPerPortion).toBe(2.75);
    expect(savings.perPortion).toBe(4.83);
    expect(savings.percentage).toBe(64);
  });

  it("toont geen besparing als de referentieprijs ouder is dan 30 dagen", () => {
    expect(computeSavings({ ...base, referenceDate: "2026-09-08" })).toBeNull();
  });

  it("toont de besparing nog wel op precies 30 dagen", () => {
    expect(computeSavings({ ...base, referenceDate: "2026-09-09" })).not.toBeNull();
  });

  it("geeft een negatieve besparing terug als het mandje duurder is", () => {
    const savings = computeSavings({ ...base, basketCost: 60 })!;

    expect(savings.perPortion).toBeLessThan(0);
    expect(savings.percentage).toBeLessThan(0);
  });

  it("weigert een aantal porties van nul", () => {
    expect(() => computeSavings({ ...base, portions: 0 })).toThrow("porties");
  });
});

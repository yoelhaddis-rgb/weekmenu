import { describe, expect, it } from "vitest";
import { planPackages } from "./packages";

describe("planPackages", () => {
  it("kiest één verpakking als die de behoefte precies dekt", () => {
    const plan = planPackages(500, [{ id: "spaghetti-500", size: 500, price: 0.69 }]);

    expect(plan.packs).toEqual([
      { productId: "spaghetti-500", count: 1, size: 500, unitPrice: 0.69 },
    ]);
    expect(plan.cost).toBe(0.69);
    expect(plan.waste).toBe(0);
  });

  it("rondt af naar boven en rapporteert het restant", () => {
    const plan = planPackages(600, [{ id: "spaghetti-500", size: 500, price: 0.69 }]);

    expect(plan.packs[0].count).toBe(2);
    expect(plan.cost).toBe(1.38);
    expect(plan.waste).toBe(400);
  });

  it("kiest de goedkoopste combinatie van maten", () => {
    const plan = planPackages(700, [
      { id: "a-500", size: 500, price: 1.0 },
      { id: "b-250", size: 250, price: 0.6 },
      { id: "c-1000", size: 1000, price: 2.5 },
    ]);

    expect(plan.cost).toBe(1.6);
    expect(plan.packs.map((p) => [p.productId, p.count]).sort()).toEqual([
      ["a-500", 1],
      ["b-250", 1],
    ]);
  });

  it("gebruikt de bonusprijs als die lager is", () => {
    const plan = planPackages(500, [
      { id: "gewoon", size: 500, price: 0.69 },
      { id: "bonus", size: 500, price: 0.69, bonusPrice: 0.52 },
    ]);

    expect(plan.packs[0].productId).toBe("bonus");
    expect(plan.cost).toBe(0.52);
  });

  it("geeft bij gelijke kosten de voorkeur aan het kleinste restant", () => {
    const plan = planPackages(400, [
      { id: "groot", size: 1000, price: 1.0 },
      { id: "klein", size: 400, price: 1.0 },
    ]);

    expect(plan.packs[0].productId).toBe("klein");
    expect(plan.waste).toBe(0);
  });

  it("geeft geen verpakkingen als er niets nodig is", () => {
    const plan = planPackages(0, [{ id: "x", size: 500, price: 1 }]);

    expect(plan).toEqual({ packs: [], cost: 0, waste: 0 });
  });

  it("geeft een duidelijke fout zonder kandidaatproducten", () => {
    expect(() => planPackages(100, [])).toThrow("geen kandidaatproducten");
  });

  it("weigert een ongeldige verpakkingsgrootte in plaats van te blijven hangen", () => {
    for (const size of [0, -5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => planPackages(100, [{ id: "x", size, price: 1 }]), String(size)).toThrow("verpakkingsgrootte");
    }
  });

  it("weigert een ongeldige prijs", () => {
    expect(() => planPackages(100, [{ id: "x", size: 100, price: -1 }])).toThrow("prijs");
    expect(() => planPackages(100, [{ id: "x", size: 100, price: Number.NaN }])).toThrow("prijs");
  });

  it("blijft snel bij veel identieke kandidaten", () => {
    const candidates = Array.from({ length: 20 }, (_, i) => ({ id: `p${String(i).padStart(2, "0")}`, size: 500, price: 1 }));

    const started = Date.now();
    const plan = planPackages(6000, candidates);

    expect(Date.now() - started).toBeLessThan(1000);
    expect(plan.cost).toBe(12);
  });

  it("geeft een duidelijke fout als de behoefte absurd veel verpakkingen vraagt (bijvoorbeeld door een eenheidsfout)", () => {
    const candidates = [
      { id: "a", size: 1, price: 1 },
      { id: "b", size: 2, price: 1.5 },
      { id: "c", size: 5, price: 3 },
    ];

    expect(() => planPackages(1500, candidates)).toThrow("onredelijk veel verpakkingen");
  });

  it("kiest bij volledig gelijke producten altijd dezelfde, ongeacht de volgorde", () => {
    const a = { id: "merk-a", size: 500, price: 1 };
    const b = { id: "merk-b", size: 500, price: 1 };

    expect(planPackages(500, [a, b]).packs[0].productId).toBe("merk-a");
    expect(planPackages(500, [b, a]).packs[0].productId).toBe("merk-a");
  });
});

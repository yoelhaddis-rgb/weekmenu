import { describe, expect, it } from "vitest";
import type { Basket, Catalog, CandidateProduct } from "./algorithm/types";
import { assertSnapshotFresh, basketPriceDate, withValidBonuses } from "./snapshot";

describe("assertSnapshotFresh", () => {
  it("accepteert een snapshot van vandaag en van precies 7 dagen oud", () => {
    expect(() => assertSnapshotFresh("2026-10-05", "2026-10-05")).not.toThrow();
    expect(() => assertSnapshotFresh("2026-10-05", "2026-10-12")).not.toThrow();
  });

  it("weigert een snapshot die ouder is dan 7 dagen, met de leeftijd in de melding", () => {
    expect(() => assertSnapshotFresh("2026-10-05", "2026-10-13")).toThrow("verouderd");
    expect(() => assertSnapshotFresh("2026-10-05", "2026-10-13")).toThrow("8 dagen");
  });

  it("laat de maximale leeftijd instellen", () => {
    expect(() => assertSnapshotFresh("2026-10-05", "2026-10-09", 3)).toThrow("verouderd");
  });

  it("weigert een snapshotdatum in de toekomst", () => {
    expect(() => assertSnapshotFresh("2026-10-20", "2026-10-05")).toThrow("toekomst");
  });
});

describe("withValidBonuses", () => {
  const product = (over: Partial<CandidateProduct>): CandidateProduct => ({
    id: "1",
    size: 500,
    price: 1,
    ...over,
  });

  it("houdt een bonus die nog geldig is", () => {
    const [p] = withValidBonuses(
      [product({ bonusPrice: 0.5, bonusValidFrom: "2026-10-05", bonusValidUntil: "2026-10-11" })],
      "2026-10-11",
    );

    expect(p.bonusPrice).toBe(0.5);
  });

  it("laat een verlopen bonus vallen en houdt de normale prijs", () => {
    const [p] = withValidBonuses(
      [product({ bonusPrice: 0.5, bonusValidFrom: "2026-09-28", bonusValidUntil: "2026-10-04" })],
      "2026-10-05",
    );

    expect(p.bonusPrice).toBeUndefined();
    expect(p.bonusValidUntil).toBeUndefined();
    expect(p.price).toBe(1);
  });

  it("laat een bonus vallen die nog niet is begonnen", () => {
    const [p] = withValidBonuses(
      [product({ bonusPrice: 0.5, bonusValidFrom: "2026-10-07", bonusValidUntil: "2026-10-11" })],
      "2026-10-06",
    );

    expect(p.bonusPrice).toBeUndefined();
    expect(p.bonusValidFrom).toBeUndefined();
    expect(p.price).toBe(1);
  });

  it("telt een bonus op de dag dat hij begint al mee", () => {
    const [p] = withValidBonuses(
      [product({ bonusPrice: 0.5, bonusValidFrom: "2026-10-07", bonusValidUntil: "2026-10-11" })],
      "2026-10-07",
    );

    expect(p.bonusPrice).toBe(0.5);
  });

  it("laat een bonus zonder begindatum vallen, want dan is onbekend of hij al loopt", () => {
    const [p] = withValidBonuses([product({ bonusPrice: 0.5, bonusValidUntil: "2026-10-11" })], "2026-10-05");

    expect(p.bonusPrice).toBeUndefined();
  });

  it("laat een bonus zonder einddatum vallen, want de geldigheid is dan onbekend", () => {
    const [p] = withValidBonuses([product({ bonusPrice: 0.5 })], "2026-10-05");

    expect(p.bonusPrice).toBeUndefined();
  });

  it("laat producten zonder bonus ongemoeid", () => {
    const input = product({ primary: false });

    expect(withValidBonuses([input], "2026-10-05")).toEqual([input]);
  });
});

describe("basketPriceDate", () => {
  const catalog: Catalog = {
    ingredients: {},
    products: {
      rijst: [{ id: "1", size: 500, price: 1, seen: "2026-11-10" }],
      olie: [{ id: "2", size: 250, price: 2, seen: "2026-10-01" }],
      zout: [{ id: "3", size: 100, price: 1 }],
    },
  };
  const basketOf = (...productIds: string[]): Basket => ({
    lines: productIds.map((productId) => ({
      ingredientId: { "1": "rijst", "2": "olie", "3": "zout" }[productId] ?? productId,
      need: 1,
      substituted: false,
      plan: { packs: [{ productId, count: 1, size: 1, unitPrice: 1 }], cost: 1, waste: 0 },
    })),
    cost: productIds.length,
    verseWasteValue: 0,
    score: productIds.length,
  });

  it("neemt de oudste gezien-datum van de producten in het mandje", () => {
    expect(basketPriceDate(basketOf("1", "2"), catalog, "2026-11-12")).toBe("2026-10-01");
  });

  it("negeert oude producten die niet in het mandje zitten", () => {
    expect(basketPriceDate(basketOf("1"), catalog, "2026-11-12")).toBe("2026-11-10");
  });

  it("valt voor een product zonder gezien terug op de opgegeven datum", () => {
    expect(basketPriceDate(basketOf("1", "3"), catalog, "2026-11-01")).toBe("2026-11-01");
  });

  it("geeft de terugvaldatum als er niets te kopen is", () => {
    expect(basketPriceDate(basketOf(), catalog, "2026-11-01")).toBe("2026-11-01");
  });
});

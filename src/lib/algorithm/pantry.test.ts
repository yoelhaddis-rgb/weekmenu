import { describe, expect, it } from "vitest";
import { applyStock, settleStock } from "./pantry";
import type { Basket, Ingredient } from "./types";

const ing = (over: Partial<Ingredient> = {}): Ingredient => ({
  naam: "Test",
  type: "staple",
  houdbaarheid: "droog",
  eenheid: "g",
  ...over,
});

const TODAY = "2026-10-04";
const daysAgo = (days: number) => {
  const d = new Date(`${TODAY}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
};

const emptyBasket = (lines: Basket["lines"] = []): Basket => ({
  lines,
  cost: 0,
  verseWasteValue: 0,
  score: 0,
});

describe("applyStock", () => {
  it("laat een ingrediënt weg als het restant binnen de cooldown de hele behoefte dekt", () => {
    const result = applyStock(
      { rijst: 150 },
      [{ ingredientId: "rijst", amountLeft: 400, purchasedOn: daysAgo(7) }],
      { rijst: ing() },
      TODAY,
    );

    expect(result.remainingNeeds).toEqual({});
    expect(result.coverage[0]).toMatchObject({ ingredientId: "rijst", covered: 150 });
  });

  it("trekt het restant af als het de behoefte maar deels dekt", () => {
    const result = applyStock(
      { rijst: 250 },
      [{ ingredientId: "rijst", amountLeft: 100, purchasedOn: daysAgo(7) }],
      { rijst: ing() },
      TODAY,
    );

    expect(result.remainingNeeds).toEqual({ rijst: 150 });
  });

  it("negeert voorraad waarvan de cooldown is verstreken", () => {
    const result = applyStock(
      { rijst: 150 },
      [{ ingredientId: "rijst", amountLeft: 400, purchasedOn: daysAgo(91) }],
      { rijst: ing() },
      TODAY,
    );

    expect(result.remainingNeeds).toEqual({ rijst: 150 });
    expect(result.coverage).toEqual([]);
  });

  it("dekt een vers ingrediënt nooit met voorraad uit een eerdere week", () => {
    const result = applyStock(
      { tomaten: 300 },
      [{ ingredientId: "tomaten", amountLeft: 200, purchasedOn: daysAgo(3) }],
      { tomaten: ing({ houdbaarheid: "vers" }) },
      TODAY,
    );

    expect(result.remainingNeeds).toEqual({ tomaten: 300 });
  });

  it("gebruikt de oudste voorraad eerst", () => {
    const result = applyStock(
      { rijst: 250 },
      [
        { ingredientId: "rijst", amountLeft: 200, purchasedOn: daysAgo(10) },
        { ingredientId: "rijst", amountLeft: 200, purchasedOn: daysAgo(3) },
      ],
      { rijst: ing() },
      TODAY,
    );

    expect(result.remainingNeeds).toEqual({});
    expect(result.coverage[0].elapsedFraction).toBeCloseTo(10 / 90);
  });

  it("meldt welk deel van de cooldown is verstreken, voor de reviewdrempel", () => {
    const result = applyStock(
      { olie: 20 },
      [{ ingredientId: "olie", amountLeft: 200, purchasedOn: daysAgo(49) }],
      { olie: ing() },
      TODAY,
    );

    expect(result.coverage[0].elapsedFraction).toBeCloseTo(49 / 90);
  });

  it("gebruikt de korte cooldown van koelkastproducten", () => {
    const result = applyStock(
      { boter: 20 },
      [{ ingredientId: "boter", amountLeft: 200, purchasedOn: daysAgo(15) }],
      { boter: ing({ houdbaarheid: "koelkast" }) },
      TODAY,
    );

    expect(result.remainingNeeds).toEqual({ boter: 20 });
  });
});

describe("settleStock", () => {
  const line = (ingredientId: string, need: number, waste: number): Basket["lines"][number] => ({
    ingredientId,
    need,
    plan: { packs: [], cost: 0, waste },
    substituted: false,
  });

  it("zet het restant van een houdbaar ingrediënt in de voorraad", () => {
    const next = settleStock([], [], emptyBasket([line("rijst", 150, 250)]), { rijst: ing() }, TODAY);

    expect(next).toEqual([{ ingredientId: "rijst", amountLeft: 250, purchasedOn: TODAY }]);
  });

  it("neemt geen restant op van een vers ingrediënt", () => {
    const next = settleStock([], [], emptyBasket([line("tomaten", 300, 200)]), {
      tomaten: ing({ houdbaarheid: "vers" }),
    }, TODAY);

    expect(next).toEqual([]);
  });

  it("telt een aangebroken blik niet als voorraad", () => {
    const next = settleStock([], [], emptyBasket([line("bonen", 0.5, 0.5)]), {
      bonen: ing({ eenheid: "blik" }),
    }, TODAY);

    expect(next).toEqual([]);
  });

  it("telt hele ongeopende blikken wel als voorraad", () => {
    const next = settleStock([], [], emptyBasket([line("bonen", 1, 1)]), {
      bonen: ing({ eenheid: "blik" }),
    }, TODAY);

    expect(next).toEqual([{ ingredientId: "bonen", amountLeft: 1, purchasedOn: TODAY }]);
  });

  it("verbruikt de gebruikte voorraad en behoudt de aankoopdatum van het rest", () => {
    const stock = [{ ingredientId: "rijst", amountLeft: 400, purchasedOn: daysAgo(7) }];
    const next = settleStock(
      stock,
      [{ ingredientId: "rijst", covered: 150, elapsedFraction: 7 / 90 }],
      emptyBasket(),
      { rijst: ing() },
      TODAY,
    );

    expect(next).toEqual([{ ingredientId: "rijst", amountLeft: 250, purchasedOn: daysAgo(7) }]);
  });

  it("gooit verlopen voorraad weg", () => {
    const stock = [{ ingredientId: "rijst", amountLeft: 400, purchasedOn: daysAgo(91) }];

    expect(settleStock(stock, [], emptyBasket(), { rijst: ing() }, TODAY)).toEqual([]);
  });
});

describe("cooldown-grenzen", () => {
  const covers = (houdbaarheid: "koelkast" | "droog", days: number) =>
    applyStock(
      { x: 10 },
      [{ ingredientId: "x", amountLeft: 100, purchasedOn: daysAgo(days) }],
      { x: ing({ houdbaarheid }) },
      TODAY,
    ).coverage.length > 0;

  it("telt koelkastvoorraad tot en met dag 13, op dag 14 is die verlopen", () => {
    expect(covers("koelkast", 13)).toBe(true);
    expect(covers("koelkast", 14)).toBe(false);
  });

  it("telt droge voorraad tot en met dag 89, op dag 90 is die verlopen", () => {
    expect(covers("droog", 89)).toBe(true);
    expect(covers("droog", 90)).toBe(false);
  });

  it("negeert voorraad met een aankoopdatum in de toekomst", () => {
    const result = applyStock(
      { x: 10 },
      [{ ingredientId: "x", amountLeft: 100, purchasedOn: daysAgo(-5) }],
      { x: ing() },
      TODAY,
    );

    expect(result.coverage).toEqual([]);
    expect(result.remainingNeeds).toEqual({ x: 10 });
  });
});

import { describe, expect, it } from "vitest";
import { aggregateNeeds, planBasket } from "./basket";
import type { Catalog, Ingredient, Recipe } from "./types";

const ing = (over: Partial<Ingredient> = {}): Ingredient => ({
  naam: "Testingrediënt",
  type: "staple",
  houdbaarheid: "droog",
  eenheid: "g",
  ...over,
});

const recipe = (id: string, lines: [string, number][]): Recipe => ({
  id,
  naam: id,
  keuken: "test",
  vegetarisch: true,
  ingredienten: lines.map(([lineId, hoeveelheid]) => ({ id: lineId, hoeveelheid })),
});

describe("aggregateNeeds", () => {
  it("telt dezelfde ingrediënten uit meerdere recepten bij elkaar op", () => {
    const needs = aggregateNeeds([
      recipe("a", [["spaghetti", 250], ["olijfolie", 20]]),
      recipe("b", [["spaghetti", 250]]),
    ]);

    expect(needs).toEqual({ spaghetti: 500, olijfolie: 20 });
  });
});

describe("planBasket", () => {
  it("dekt twee recepten met één hele verpakking als de som precies past", () => {
    const catalog: Catalog = {
      ingredients: { spaghetti: ing() },
      products: { spaghetti: [{ id: "sp-500", size: 500, price: 0.69 }] },
    };

    const basket = planBasket({ spaghetti: 500 }, catalog);

    expect(basket.lines[0].plan.packs[0].count).toBe(1);
    expect(basket.cost).toBe(0.69);
    expect(basket.lines[0].plan.waste).toBe(0);
  });

  it("rekent zonder verpakkingsmatch gewoon de benodigde verpakkingen, zonder overlapkorting", () => {
    const catalog: Catalog = {
      ingredients: { x: ing() },
      products: { x: [{ id: "x-200", size: 200, price: 1.0 }] },
    };

    const basket = planBasket({ x: 300 }, catalog);

    expect(basket.lines[0].plan.packs[0].count).toBe(2);
    expect(basket.cost).toBe(2.0);
  });

  it("kiest bij een staple het bonusproduct als dat goedkoper is", () => {
    const catalog: Catalog = {
      ingredients: { boter: ing({ type: "staple" }) },
      products: {
        boter: [
          { id: "gewoon", size: 250, price: 2.0 },
          { id: "bonus", size: 250, price: 2.0, bonusPrice: 1.5 },
        ],
      },
    };

    const basket = planBasket({ boter: 250 }, catalog);

    expect(basket.lines[0].plan.packs[0].productId).toBe("bonus");
  });

  it("gebruikt bij een bepalend ingrediënt alleen primaire producten, ook als een ander goedkoper is", () => {
    const catalog: Catalog = {
      ingredients: { mozzarella: ing({ type: "bepalend" }) },
      products: {
        mozzarella: [
          { id: "primair", size: 200, price: 1.5, primary: true },
          { id: "goedkoper-alternatief", size: 200, price: 0.5, primary: false },
        ],
      },
    };

    const basket = planBasket({ mozzarella: 200 }, catalog);

    expect(basket.lines[0].plan.packs[0].productId).toBe("primair");
    expect(basket.lines[0].substituted).toBe(false);
  });

  it("valt terug op een alternatief en markeert dat als substitutie als het primaire product niet leverbaar is", () => {
    const catalog: Catalog = {
      ingredients: { mozzarella: ing({ type: "bepalend" }) },
      products: {
        mozzarella: [
          { id: "primair", size: 200, price: 1.5, primary: true, available: false },
          { id: "alternatief", size: 200, price: 1.8, primary: false },
        ],
      },
    };

    const basket = planBasket({ mozzarella: 200 }, catalog);

    expect(basket.lines[0].plan.packs[0].productId).toBe("alternatief");
    expect(basket.lines[0].substituted).toBe(true);
  });

  it("telt de onbenutte waarde van verse ingrediënten mee in de score", () => {
    const catalog: Catalog = {
      ingredients: { basilicum: ing({ houdbaarheid: "vers" }) },
      products: { basilicum: [{ id: "b-200", size: 200, price: 1.0 }] },
    };

    const basket = planBasket({ basilicum: 150 }, catalog);

    expect(basket.verseWasteValue).toBe(0.25);
    expect(basket.score).toBe(1.25);
  });

  it("telt een restant van een houdbaar ingrediënt niet als verspilling", () => {
    const catalog: Catalog = {
      ingredients: { rijst: ing({ houdbaarheid: "droog" }) },
      products: { rijst: [{ id: "r-400", size: 400, price: 1.0 }] },
    };

    const basket = planBasket({ rijst: 150 }, catalog);

    expect(basket.verseWasteValue).toBe(0);
    expect(basket.score).toBe(1.0);
  });

  it("geeft een duidelijke fout voor een ingrediënt zonder producten", () => {
    const catalog: Catalog = { ingredients: { x: ing() }, products: {} };

    expect(() => planBasket({ x: 100 }, catalog)).toThrow("x");
  });
});

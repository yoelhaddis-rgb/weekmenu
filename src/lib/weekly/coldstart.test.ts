import { describe, expect, it } from "vitest";
import type { Catalog, Ingredient, Recipe } from "../algorithm/types";
import { coldStartChecklist, stockFromChecklist } from "./coldstart";

const ing = (over: Partial<Ingredient> = {}): Ingredient => ({
  naam: "Test",
  type: "staple",
  houdbaarheid: "droog",
  eenheid: "g",
  ...over,
});

const rec = (id: string, ids: string[]): Recipe => ({
  id,
  naam: id,
  keuken: "k",
  vegetarisch: true,
  ingredienten: ids.map((i) => ({ id: i, hoeveelheid: 10 })),
});

const ingredients: Record<string, Ingredient> = {
  olie: ing(),
  rijst: ing(),
  boter: ing({ houdbaarheid: "koelkast" }),
  tomaten: ing({ houdbaarheid: "vers" }),
  parmezaan: ing({ type: "bepalend", houdbaarheid: "koelkast" }),
};

describe("coldStartChecklist", () => {
  const recipes = [
    rec("r1", ["olie", "rijst", "tomaten", "parmezaan"]),
    rec("r2", ["olie", "rijst", "tomaten", "boter"]),
    rec("r3", ["olie", "tomaten", "parmezaan"]),
  ];

  it("toont alleen houdbare staples, het vaakst gebruikte eerst", () => {
    expect(coldStartChecklist(recipes, ingredients)).toEqual(["olie", "rijst", "boter"]);
  });

  it("sluit verse en bepalende ingrediënten uit", () => {
    const list = coldStartChecklist(recipes, ingredients);

    expect(list).not.toContain("tomaten");
    expect(list).not.toContain("parmezaan");
  });

  it("kapt de lijst af op de limiet", () => {
    expect(coldStartChecklist(recipes, ingredients, 2)).toEqual(["olie", "rijst"]);
  });

  it("sorteert bij gelijk gebruik op id, zodat de lijst stabiel is", () => {
    const tie = [rec("a", ["boter", "rijst"])];

    expect(coldStartChecklist(tie, ingredients)).toEqual(["boter", "rijst"]);
  });
});

describe("stockFromChecklist", () => {
  const catalog: Catalog = {
    ingredients: {
      olie: ing({ eenheid: "ml" }),
      bonen: ing({ eenheid: "blik" }),
      tomaten: ing({ houdbaarheid: "vers" }),
    },
    products: {
      olie: [
        { id: "1", size: 250, price: 3 },
        { id: "2", size: 500, price: 5 },
      ],
      bonen: [{ id: "3", size: 0.5, price: 1 }, { id: "4", size: 1, price: 1.5 }],
      tomaten: [{ id: "5", size: 500, price: 2 }],
    },
  };

  it("neemt aan dat de klant een hele grootste verpakking heeft, met de aankoopdatum van vandaag", () => {
    expect(stockFromChecklist(["olie"], catalog, "2026-10-09")).toEqual([
      { ingredientId: "olie", amountLeft: 500, purchasedOn: "2026-10-09" },
    ]);
  });

  it("overslaat verse en onbekende ingrediënten", () => {
    expect(stockFromChecklist(["tomaten", "bestaatniet"], catalog, "2026-10-09")).toEqual([]);
  });

  it("telt blikken als hele blikken", () => {
    expect(stockFromChecklist(["bonen"], catalog, "2026-10-09")).toEqual([
      { ingredientId: "bonen", amountLeft: 1, purchasedOn: "2026-10-09" },
    ]);
  });

  it("geeft niets terug als de klant niets aanvinkt", () => {
    expect(stockFromChecklist([], catalog, "2026-10-09")).toEqual([]);
  });
});

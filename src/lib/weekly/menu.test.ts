import { describe, expect, it } from "vitest";
import type { Catalog, Ingredient, Recipe } from "../algorithm/types";
import { buildWeeklyMenu, preflight, recomputeOption } from "./menu";
import { DEFAULT_RECIPE_COUNT, parseRecipeCount } from "./recipeCount";
import type { MenuContext, Reference } from "./types";

const TODAY = "2026-10-09";
const daysAgo = (days: number) => {
  const d = new Date(`${TODAY}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
};

const ing = (over: Partial<Ingredient> = {}): Ingredient => ({
  naam: "Test",
  type: "staple",
  houdbaarheid: "droog",
  eenheid: "g",
  ...over,
});

const rec = (id: string, keuken: string, lines: [string, number][]): Recipe => ({
  id,
  naam: id,
  keuken,
  vegetarisch: true,
  ingredienten: lines.map(([lineId, hoeveelheid]) => ({ id: lineId, hoeveelheid })),
});

const catalog: Catalog = {
  ingredients: { rijst: ing({ naam: "Rijst" }), olie: ing({ naam: "Olie" }) },
  products: {
    rijst: [{ id: "101", name: "AH Rijst 400 g", size: 400, price: 1.0 }],
    olie: [{ id: "102", name: "AH Olie 250 ml", size: 250, price: 2.0 }],
  },
};

const recipes = [1, 2, 3, 4].map((n) => rec(`a${n}`, "a", [["rijst", 200], ["olie", 20]]));

const reference: Reference = { prijsPerPortie: 7.58, datum: "2026-09-29", bron: "test", portiesPerBox: 6 };
const ctx: MenuContext = { recipes, catalog, reference, today: TODAY };
const empty = { history: [], stock: [] };

describe("buildWeeklyMenu", () => {
  it("geeft de keuken en de beste optie eerst, met maximaal 2 alternatieven", () => {
    const menu = buildWeeklyMenu(ctx, empty)!;

    expect(menu.keuken).toBe("a");
    expect(menu.options.length).toBeGreaterThanOrEqual(1);
    expect(menu.options.length).toBeLessThanOrEqual(3);
    expect(menu.options[0].recipeIds).toHaveLength(3);
  });

  it("bouwt per optie een AH-link, productregels en een boodschappenlijst met namen en kosten", () => {
    const [best] = buildWeeklyMenu(ctx, empty)!.options;

    // 3 recepten: 600 g rijst en 60 ml olie
    expect(best.url).toBe("https://www.ah.nl/mijnlijst/add-multiple?p=101:2&p=102:1");
    expect(best.items).toEqual([
      { productId: "101", count: 2 },
      { productId: "102", count: 1 },
    ]);
    expect(best.shoppingList).toEqual([
      { ingredientId: "rijst", productId: "101", name: "AH Rijst 400 g", count: 2, unitPrice: 1, lineCost: 2 },
      { ingredientId: "olie", productId: "102", name: "AH Olie 250 ml", count: 1, unitPrice: 2, lineCost: 2 },
    ]);
    expect(best.cost).toBe(4);
  });

  it("rekent de besparing per portie uit tegenover de referentieprijs", () => {
    const [best] = buildWeeklyMenu(ctx, empty)!.options;

    expect(best.savings).toEqual({ basketPerPortion: 0.67, perPortion: 6.91, percentage: 91 });
  });

  it("laat de besparing weg als de referentieprijs te oud is", () => {
    const stale = { ...ctx, reference: { ...reference, datum: "2026-08-01" } };

    expect(buildWeeklyMenu(stale, empty)!.options[0].savings).toBeNull();
  });

  it("geeft null als er geen menu mogelijk is", () => {
    expect(buildWeeklyMenu({ ...ctx, recipes: recipes.slice(0, 2) }, empty)).toBeNull();
  });

  it("zet een pantry-aanname in de review zodra die half over de cooldown is", () => {
    const state = {
      history: [],
      stock: [{ ingredientId: "olie", amountLeft: 250, purchasedOn: daysAgo(50) }],
    };
    const [best] = buildWeeklyMenu(ctx, state)!.options;

    expect(best.review).toEqual([
      expect.objectContaining({ type: "voorraad", ingredientId: "olie" }),
    ]);
    expect(best.items).toEqual([{ productId: "101", count: 2 }]);
  });

  it("heeft geen link als alles al in huis is", () => {
    const state = {
      history: [],
      stock: [
        { ingredientId: "rijst", amountLeft: 1000, purchasedOn: daysAgo(3) },
        { ingredientId: "olie", amountLeft: 500, purchasedOn: daysAgo(3) },
      ],
    };
    const [best] = buildWeeklyMenu(ctx, state)!.options;

    expect(best.url).toBeNull();
    expect(best.items).toEqual([]);
    expect(best.cost).toBe(0);
  });
});

describe("recomputeOption", () => {
  const stock = [{ ingredientId: "olie", amountLeft: 250, purchasedOn: daysAgo(50) }];

  it("zet een ingrediënt dat de klant niet in huis heeft alsnog in het mandje, zonder review erover", () => {
    const option = recomputeOption(ctx, stock, ["a1", "a2", "a3"], ["olie"]);

    expect(option.items).toEqual([
      { productId: "101", count: 2 },
      { productId: "102", count: 1 },
    ]);
    expect(option.review).toEqual([]);
  });

  it("laat de voorraad ongemoeid voor ingrediënten die de klant niet corrigeert", () => {
    const option = recomputeOption(ctx, stock, ["a1", "a2", "a3"], []);

    expect(option.items).toEqual([{ productId: "101", count: 2 }]);
  });

  it("gooit een fout voor een onbekend recept", () => {
    expect(() => recomputeOption(ctx, stock, ["a1", "a2", "bestaatniet"], [])).toThrow("bestaatniet");
  });
});

describe("preflight", () => {
  const full = { ...ctx, snapshotDate: "2026-10-08" };

  it("geeft geen problemen als alles klopt", () => {
    const { options } = buildWeeklyMenu(ctx, empty)!;

    expect(preflight(options, full)).toEqual([]);
  });

  it("meldt een verouderde prijssnapshot als fout", () => {
    const { options } = buildWeeklyMenu(ctx, empty)!;
    const stale = options.map((o) => ({ ...o, priceDate: "2026-09-01" }));
    const problems = preflight(stale, full).filter((p) => p.severity === "fout");

    expect(problems.length).toBe(options.length);
    expect(problems.slice(0, 1)).toEqual([
      expect.objectContaining({ severity: "fout", bericht: expect.stringContaining("verouderd") }),
    ]);
  });

  it("waarschuwt als de besparing niet te tonen is", () => {
    const stale = { ...ctx, reference: { ...reference, datum: "2026-08-01" } };
    const { options } = buildWeeklyMenu(stale, empty)!;
    const problems = preflight(options, { ...full, reference: stale.reference });

    expect(problems).toEqual([
      expect.objectContaining({ severity: "waarschuwing", bericht: expect.stringContaining("besparing") }),
    ]);
  });

  it("waarschuwt voor een optie zonder mandje", () => {
    const all = {
      history: [],
      stock: [
        { ingredientId: "rijst", amountLeft: 1000, purchasedOn: daysAgo(3) },
        { ingredientId: "olie", amountLeft: 500, purchasedOn: daysAgo(3) },
      ],
    };
    const { options } = buildWeeklyMenu(ctx, all)!;
    const problems = preflight(options, full);

    expect(problems.some((p) => p.severity === "waarschuwing" && p.bericht.includes("mandje"))).toBe(true);
  });
});

describe("opgeslagen mandje en dekking", () => {
  it("bewaart het mandje en de voorraaddekking in de optie, zodat bevestigen niet opnieuw hoeft te rekenen", () => {
    const state = {
      history: [],
      stock: [{ ingredientId: "olie", amountLeft: 250, purchasedOn: daysAgo(50) }],
    };
    const [best] = buildWeeklyMenu(ctx, state)!.options;

    expect(best.basket.lines.map((l) => l.ingredientId)).toEqual(["rijst"]);
    expect(best.coverage).toEqual([expect.objectContaining({ ingredientId: "olie", covered: 60 })]);
    expect(best.selfArranged).toEqual([]);
  });
});

describe("een afgewezen vervanging", () => {
  const subCatalog: Catalog = {
    ingredients: { rijst: ing({ naam: "Rijst" }), mozzarella: ing({ naam: "Mozzarella", type: "bepalend" }) },
    products: {
      rijst: [{ id: "101", name: "AH Rijst 400 g", size: 400, price: 1.0 }],
      mozzarella: [
        { id: "104", name: "Mozzarella origineel", size: 200, price: 1.0, primary: true, available: false },
        { id: "103", name: "Mozzarella alternatief", size: 200, price: 1.5, primary: false },
      ],
    },
  };
  const subRecipes = [1, 2, 3].map((n) => rec(`b${n}`, "b", [["rijst", 100], ["mozzarella", 50]]));
  const subCtx: MenuContext = { recipes: subRecipes, catalog: subCatalog, reference, today: TODAY };

  it("toont een vervangend product eerst ter review", () => {
    const [best] = buildWeeklyMenu(subCtx, empty)!.options;

    expect(best.review).toEqual([{ type: "substitutie", ingredientId: "mozzarella" }]);
    expect(best.items).toContainEqual({ productId: "103", count: 1 });
  });

  it("haalt het vervangende product uit het mandje en zet het ingrediënt bij 'zelf regelen'", () => {
    const option = recomputeOption(subCtx, [], ["b1", "b2", "b3"], [], ["mozzarella"]);

    expect(option.items).toEqual([{ productId: "101", count: 1 }]);
    expect(option.selfArranged).toEqual(["mozzarella"]);
    expect(option.cost).toBe(1);
    expect(option.review).toEqual([]);
    expect(option.url).toBe("https://www.ah.nl/mijnlijst/add-multiple?p=101:1");
  });

  it("houdt de besparing gelijk: een afgewezen product telt mee voor de vergelijking, dus de claim wordt niet opgeblazen", () => {
    const rejected = recomputeOption(subCtx, [], ["b1", "b2", "b3"], [], ["mozzarella"]);
    const kept = recomputeOption(subCtx, [], ["b1", "b2", "b3"], [], []);

    expect(rejected.cost).toBeLessThan(kept.cost);
    expect(rejected.savings).toEqual(kept.savings);
  });

  it("wijst alleen vervangingen af, geen gewone producten", () => {
    const option = recomputeOption(ctx, [], ["a1", "a2", "a3"], [], ["rijst"]);

    expect(option.items).toContainEqual({ productId: "101", count: 2 });
    expect(option.selfArranged).toEqual([]);
  });
});

describe("preflight: de link zelf", () => {
  const full = { ...ctx, snapshotDate: "2026-10-08" };

  it("meldt een product in het mandje dat niet in de catalogus staat als fout", () => {
    const { options } = buildWeeklyMenu(ctx, empty)!;
    const broken = [{ ...options[0], items: [{ productId: "999999", count: 1 }] }];

    expect(preflight(broken, full)).toContainEqual(
      expect.objectContaining({ severity: "fout", bericht: expect.stringContaining("999999") }),
    );
  });

  it("meldt een link die niet overeenkomt met het mandje als fout", () => {
    const { options } = buildWeeklyMenu(ctx, empty)!;
    const tampered = [{ ...options[0], url: "https://www.ah.nl/mijnlijst/add-multiple?p=101:9&p=102:1" }];

    expect(preflight(tampered, full)).toContainEqual(
      expect.objectContaining({ severity: "fout", bericht: expect.stringContaining("link") }),
    );
  });

  it("waarschuwt voor een link die te lang is voor een bericht", () => {
    const { options } = buildWeeklyMenu(ctx, empty)!;
    const long = [{ ...options[0], url: `https://www.ah.nl/mijnlijst/add-multiple?p=${"1".repeat(2100)}:1` }];

    expect(preflight(long, full)).toContainEqual(
      expect.objectContaining({ severity: "waarschuwing", bericht: expect.stringContaining("lang") }),
    );
  });
});

describe("aantal recepten per klant", () => {
  const many: MenuContext = { ...ctx, recipes: [1, 2, 3, 4, 5, 6, 7].map((n) => rec(`a${n}`, "a", [["rijst", 200], ["olie", 20]])) };

  it.each([2, 3, 6])("kiest %i recepten als de klant dat wil", (aantalRecepten) => {
    const menu = buildWeeklyMenu(many, { ...empty, aantalRecepten })!;

    for (const option of menu.options) expect(option.recipeIds).toHaveLength(aantalRecepten);
  });

  it.each([7, "4", 1.5, 1, null])("valt bij een ongeldige opgeslagen waarde (%s) terug op 3", (waarde) => {
    const menu = buildWeeklyMenu(many, { ...empty, aantalRecepten: waarde as unknown as number })!;

    expect(menu.options[0].recipeIds).toHaveLength(3);
  });

  it("kiest 3 recepten voor een klant zonder voorkeur (oude klant)", () => {
    const menu = buildWeeklyMenu(many, empty)!;

    expect(menu.options[0].recipeIds).toHaveLength(3);
  });
});

describe("parseRecipeCount", () => {
  it("laat 2 tot 6 door en heeft 3 als standaard", () => {
    expect(DEFAULT_RECIPE_COUNT).toBe(3);
    for (const n of [2, 3, 4, 5, 6]) expect(parseRecipeCount(n)).toBe(n);
  });

  it.each([1, 7, 0, 2.5, Number.NaN])("weigert %s", (n) => {
    expect(() => parseRecipeCount(n)).toThrow("2 tot 6");
  });
});

describe("prijsdatum per mandje", () => {
  const seenCatalog: Catalog = {
    ingredients: { rijst: ing({ naam: "Rijst" }), olie: ing({ naam: "Olie" }), pasta: ing({ naam: "Pasta" }) },
    products: {
      rijst: [{ id: "101", name: "AH Rijst", size: 400, price: 1.0, seen: daysAgo(1) }],
      olie: [{ id: "102", name: "AH Olie", size: 250, price: 2.0, seen: daysAgo(2) }],
      pasta: [{ id: "103", name: "AH Pasta", size: 500, price: 1.5, seen: daysAgo(30) }],
    },
  };
  const mixed = [
    rec("v1", "a", [["rijst", 200], ["olie", 20]]),
    rec("v2", "a", [["rijst", 200], ["olie", 20]]),
    rec("o1", "a", [["rijst", 200], ["pasta", 100]]),
  ];
  const seenCtx: MenuContext & { snapshotDate: string } = {
    recipes: mixed,
    catalog: seenCatalog,
    reference,
    today: TODAY,
    snapshotDate: daysAgo(30),
  };

  it("geeft een mandje de oudste gezien van zijn producten", () => {
    expect(recomputeOption(seenCtx, [], ["v1", "v2"], []).priceDate).toBe(daysAgo(2));
    expect(recomputeOption(seenCtx, [], ["v1", "o1"], []).priceDate).toBe(daysAgo(30));
  });

  it("laat een mandje met alleen verse producten door preflight, ook al zijn andere producten oud", () => {
    const fresh = recomputeOption(seenCtx, [], ["v1", "v2"], []);
    expect(preflight([fresh], seenCtx).filter((p) => p.severity === "fout")).toEqual([]);
  });

  it("weigert een mandje met een product ouder dan 7 dagen", () => {
    const stale = recomputeOption(seenCtx, [], ["v1", "o1"], []);
    const errors = preflight([stale], seenCtx).filter((p) => p.severity === "fout");
    expect(errors.map((e) => e.bericht).join(" ")).toContain("verouderd");
  });
});

import { describe, expect, it } from "vitest";
import { loadCatalog, loadRecipes, snapshotInfo } from "../data";
import { NoProductsError } from "./basket";
import {
  cuisineLabel,
  evaluateCombo,
  MAX_RECIPES_PER_MENU,
  MIN_RECIPES_PER_MENU,
  rankOf,
  selectWeek,
  VARIETY_PENALTY_EUR,
  type HistoryEntry,
} from "./select";
import type { Catalog, Ingredient, Recipe } from "./types";

const TODAY = "2026-10-04";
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

const catalogFor = (
  ids: string[],
  overrides: Record<string, Partial<Ingredient>> = {},
  size = 200,
  price = 1,
): Catalog => ({
  ingredients: Object.fromEntries(ids.map((id) => [id, ing(overrides[id])])),
  products: Object.fromEntries(ids.map((id) => [id, [{ id: `${id}-p`, size, price }]])),
});

const five = (keuken: string) =>
  [1, 2, 3, 4, 5].map((n) => rec(`${keuken}${n}`, keuken, [["x", 100]]));

const run = (
  recipes: Recipe[],
  history: HistoryEntry[] = [],
  catalog: Catalog = catalogFor(["x"]),
) => selectWeek({ recipes, catalog, history, stock: [], today: TODAY });

describe("selectWeek: keukens en recepten", () => {
  const byKeuken = (recipes: Recipe[]) => new Map(recipes.map((r) => [r.id, r.keuken]));

  it("kiest 3 recepten en gebruikt bij gelijke prijzen liever één keuken", () => {
    const recipes = [...five("a"), ...five("b")];
    const menu = run(recipes)!;
    const kitchens = byKeuken(recipes);

    expect(menu.best.recipeIds).toHaveLength(3);
    expect(new Set(menu.best.recipeIds.map((id) => kitchens.get(id))).size).toBe(1);
    expect(menu.keuken).toBe("a");
  });

  it("mengt twee keukens als dat duidelijk goedkoper is, en noemt de keuken met de meeste recepten eerst", () => {
    // x deelt een grote verpakking (300 voor 1 euro); y en z zijn per 100 gram duur.
    const recipes = [
      rec("a1", "a", [["x", 100]]),
      rec("a2", "a", [["y", 100]]),
      rec("a3", "a", [["y", 100]]),
      rec("b1", "b", [["x", 100]]),
      rec("b2", "b", [["x", 100]]),
      rec("b3", "b", [["z", 100]]),
    ];
    const catalog = catalogFor(["x", "y", "z"], {}, 100, 5);
    catalog.products.x = [{ id: "x-p", size: 300, price: 1 }];

    const menu = run(recipes, [], catalog)!;

    expect(menu.best.recipeIds).toEqual(["a1", "b1", "b2"]);
    expect(menu.keuken).toBe("b en a");
  });

  it("gebruikt nooit meer dan 2 keukens, ook niet als 3 keukens goedkoper zouden zijn", () => {
    const recipes = [
      rec("a1", "a", [["x", 100]]),
      rec("b1", "b", [["x", 100]]),
      rec("c1", "c", [["x", 100]]),
      rec("a2", "a", [["y", 100]]),
      rec("b2", "b", [["y", 100]]),
      rec("c2", "c", [["y", 100]]),
    ];
    const catalog = catalogFor(["x", "y"], {}, 100, 5);
    catalog.products.x = [{ id: "x-p", size: 300, price: 1 }];
    const kitchens = byKeuken(recipes);

    const menu = run(recipes, [], catalog)!;

    expect(new Set(menu.best.recipeIds.map((id) => kitchens.get(id))).size).toBeLessThanOrEqual(2);
    expect(menu.best.basket.cost).toBeGreaterThan(1);
  });

  it("kan het maximum aantal keukens aanpassen", () => {
    const recipes = [
      rec("a1", "a", [["x", 100]]),
      rec("b1", "b", [["x", 100]]),
      rec("c1", "c", [["x", 100]]),
      rec("a2", "a", [["y", 100]]),
    ];
    const catalog = catalogFor(["x", "y"], {}, 100, 5);
    catalog.products.x = [{ id: "x-p", size: 300, price: 1 }];
    const input = { recipes, catalog, history: [], stock: [], today: TODAY };

    expect(selectWeek({ ...input, maxCuisines: 3 })!.best.recipeIds).toEqual(["a1", "b1", "c1"]);
    expect(selectWeek({ ...input, maxCuisines: 1 })).toBeNull();
  });

  it("geeft bij gelijke prijs de voorkeur aan een keuken die vorige week niet aan de beurt was", () => {
    const menu = run(
      [...five("a"), ...five("b")],
      [{ weekOf: daysAgo(7), keuken: "a", recipeIds: ["a1", "a2", "a3"] }],
    )!;

    expect(menu.keuken).toBe("b");
  });

  it("blijft bij dezelfde keuken als die duidelijk goedkoper is: variatie is een voorkeur, geen regel", () => {
    const a = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => rec(`a${n}`, "a", [["x", 100]]));
    const b = [1, 2, 3, 4, 5].map((n) => rec(`b${n}`, "b", [["y", 100]]));
    const catalog = catalogFor(["x", "y"], {}, 200, 1);
    catalog.products.y = [{ id: "y-p", size: 100, price: 5 }];

    const menu = run([...a, ...b], [{ weekOf: daysAgo(7), keuken: "a", recipeIds: ["a1", "a2", "a3"] }], catalog)!;

    expect(menu.keuken).toBe("a");
  });

  it("straft alleen de keuken van het vorige menu als dat recent was", () => {
    const menu = run(
      [...five("a"), ...five("b")],
      [{ weekOf: daysAgo(35), keuken: "b", recipeIds: ["b1", "b2", "b3"] }],
    )!;

    expect(menu.keuken).toBe("a");
  });

  describe("variatiestraf", () => {
    // Keuken "a" is alfabetisch eerst en krijgt dus de voorkeur bij een tie, tenzij de straf haar treft.
    const pool = () => [
      ...[1, 2, 3, 4, 5, 6, 7, 8].map((n) => rec(`a${n}`, "a", [["x", 100]])),
      ...five("b"),
    ];
    const previousB = (days: number): HistoryEntry[] => [
      { weekOf: daysAgo(days), keuken: "b", recipeIds: ["b1", "b2", "b3"] },
    ];

    it("telt het vorige menu mee tot en met 10 dagen terug", () => {
      expect(run(pool(), previousB(10))!.keuken).toBe("a");
    });

    it("telt het vorige menu niet meer mee vanaf 11 dagen terug", () => {
      // Zonder straf wint b4,b5 + ... niet: a staat alfabetisch eerst, dus a blijft kiezen; de straf voor a is dan weg.
      const prev = [{ weekOf: daysAgo(11), keuken: "a", recipeIds: ["a1", "a2", "a3"] }];
      expect(run(pool(), prev)!.keuken).toBe("a");
      const penalised = [{ weekOf: daysAgo(10), keuken: "a", recipeIds: ["a1", "a2", "a3"] }];
      expect(run(pool(), penalised)!.keuken).toBe("b");
    });

    it("laat een gestrafte combinatie verliezen van een iets duurdere zonder straf, maar niet van een veel duurdere", () => {
      const recipes = [
        ...[1, 2, 3, 4, 5].map((n) => rec(`a${n}`, "a", [["x", 100]])),
        ...[1, 2, 3].map((n) => rec(`b${n}`, "b", [["y", 100]])),
      ];
      const penalised = [{ weekOf: daysAgo(7), keuken: "a", recipeIds: ["a1", "a2", "a3"] }];
      // a4 + a5 + b1: 2 recepten uit a. b1 is niet gestraft.
      const cheap = catalogFor(["x", "y"], {}, 100, 1);
      cheap.products.y = [{ id: "y-p", size: 100, price: 1 + VARIETY_PENALTY_EUR / 2 }];
      const pricey = catalogFor(["x", "y"], {}, 100, 1);
      pricey.products.y = [{ id: "y-p", size: 100, price: 1 + VARIETY_PENALTY_EUR * 3 }];

      // Met b3 maximaal 2 keukens: a4,a5,b1 (straf 1,5) tegenover b1,b2,b3 (geen straf).
      expect(run(recipes, penalised, cheap)!.best.recipeIds).toEqual(["b1", "b2", "b3"]);
      expect(run(recipes, penalised, pricey)!.best.recipeIds).not.toEqual(["b1", "b2", "b3"]);
    });
  });

  it("kiest bij gelijke rangschikking het menu met minder keukens, ook als een gemengd menu alfabetisch eerst staat", () => {
    // a1 + a2 + b1 komt alfabetisch voor b1 + b2 + b3, maar b1,b2,b3 heeft maar 1 keuken.
    const recipes = [
      rec("a1", "a", [["x", 100]]),
      rec("a2", "b", [["x", 100]]),
      rec("a3", "c", [["x", 100]]),
      rec("z1", "z", [["x", 100]]),
      rec("z2", "z", [["x", 100]]),
      rec("z3", "z", [["x", 100]]),
    ];

    const menu = run(recipes)!;

    expect(menu.best.recipeIds).toEqual(["z1", "z2", "z3"]);
    expect(menu.keuken).toBe("z");
  });

  it("sluit recepten uit die in de afgelopen 4 weken zijn voorgesteld", () => {
    const recipes = [1, 2, 3, 4].map((n) => rec(`a${n}`, "a", [["x", 100]]));
    const menu = run(recipes, [{ weekOf: daysAgo(10), keuken: "z", recipeIds: ["a1"] }])!;

    expect(menu.best.recipeIds.sort()).toEqual(["a2", "a3", "a4"]);
  });

  it("laat de langst geleden voorgestelde recepten weer toe als anders geen menu mogelijk is", () => {
    const recipes = [1, 2, 3, 4].map((n) => rec(`a${n}`, "a", [["x", 100]]));
    const menu = run(recipes, [
      { weekOf: daysAgo(20), keuken: "z", recipeIds: ["a1"] },
      { weekOf: daysAgo(10), keuken: "z", recipeIds: ["a2"] },
    ])!;

    expect(menu.best.recipeIds.sort()).toEqual(["a1", "a3", "a4"]);
  });

  it("geeft null als er minder dan 3 recepten zijn", () => {
    const menu = run([rec("a1", "a", [["x", 100]]), rec("a2", "b", [["x", 100]])]);

    expect(menu).toBeNull();
  });
});

describe("selectWeek: prijsgewogen keuze en alternatieven", () => {
  it("kiest bij gelijk aantal verpakkingen de combinatie met het goedkoopste restant", () => {
    const recipes = [
      rec("p", "k", [["base", 100]]),
      rec("q", "k", [["base", 100]]),
      rec("r", "k", [["m", 90]]),
      rec("s", "k", [["n", 10]]),
    ];
    const catalog = catalogFor(["base", "m", "n"], {
      m: { houdbaarheid: "vers" },
      n: { houdbaarheid: "vers" },
    });
    catalog.products.m = [{ id: "m-p", size: 100, price: 1 }];
    catalog.products.n = [{ id: "n-p", size: 100, price: 1 }];

    const menu = run(recipes, [], catalog)!;

    expect(menu.best.recipeIds.sort()).toEqual(["p", "q", "r"]);
    expect(menu.alternatives).toEqual([]);
  });

  it("biedt maximaal 2 alternatieven binnen de marge naast de beste combinatie", () => {
    const menu = run([1, 2, 3, 4].map((n) => rec(`a${n}`, "a", [["x", 100]])))!;

    expect(menu.alternatives).toHaveLength(2);
    const all = [menu.best, ...menu.alternatives].map((c) => c.recipeIds.join(","));
    expect(new Set(all).size).toBe(3);
  });

  it("kiest alternatieven die echt anders zijn: liefst hoogstens 1 recept gedeeld met het menu en met elkaar", () => {
    const menu = run([1, 2, 3, 4, 5, 6].map((n) => rec(`a${n}`, "a", [["x", 100]])))!;

    const menus = [menu.best, ...menu.alternatives].map((c) => c.recipeIds);
    expect(menus).toHaveLength(3);
    for (let i = 0; i < menus.length; i++) {
      for (let j = i + 1; j < menus.length; j++) {
        expect(menus[i].filter((id) => menus[j].includes(id)).length).toBeLessThanOrEqual(1);
      }
    }
  });

  it("neemt dekking uit de voorraad mee in de uitkomst", () => {
    const menu = selectWeek({
      recipes: five("a"),
      catalog: catalogFor(["x"]),
      history: [],
      stock: [{ ingredientId: "x", amountLeft: 1000, purchasedOn: daysAgo(7) }],
      today: TODAY,
    })!;

    expect(menu.best.basket.lines).toEqual([]);
    expect(menu.best.coverage[0]).toMatchObject({ ingredientId: "x", covered: 300 });
  });

  it("koopt een nieuwe verpakking voor het deel dat de voorraad niet dekt", () => {
    const menu = selectWeek({
      recipes: five("a"),
      catalog: catalogFor(["x"]),
      history: [],
      stock: [{ ingredientId: "x", amountLeft: 100, purchasedOn: daysAgo(7) }],
      today: TODAY,
    })!;

    expect(menu.best.basket.lines[0]).toMatchObject({ ingredientId: "x", need: 200 });
    expect(menu.best.coverage[0]).toMatchObject({ covered: 100 });
  });

  it("neemt ook goedkope alternatieven op als de beste combinatie niets kost", () => {
    const recipes = [
      rec("a1", "a", [["x", 100]]),
      rec("a2", "a", [["x", 100]]),
      rec("a3", "a", [["x", 100]]),
      rec("a4", "a", [["y", 100]]),
    ];
    const catalog = catalogFor(["x", "y"], {}, 200, 0.4);

    const menu = selectWeek({
      recipes,
      catalog,
      history: [],
      stock: [{ ingredientId: "x", amountLeft: 1000, purchasedOn: daysAgo(7) }],
      today: TODAY,
    })!;

    expect(menu.best.basket.score).toBe(0);
    expect(menu.alternatives.length).toBeGreaterThan(0);
  });

  it("kiest bij gelijke scores de combinatie die alfabetisch als eerste komt", () => {
    const menu = run([1, 2, 3, 4].map((n) => rec(`a${n}`, "a", [["x", 100]])))!;

    expect(menu.best.recipeIds).toEqual(["a1", "a2", "a3"]);
  });
});

describe("selectWeek: grenzen en ontbrekende producten", () => {
  it("sluit een recept uit dat precies 28 dagen geleden is voorgesteld", () => {
    const recipes = [1, 2, 3, 4].map((n) => rec(`a${n}`, "a", [["x", 100]]));
    const menu = run(recipes, [{ weekOf: daysAgo(28), keuken: "z", recipeIds: ["a1"] }])!;

    expect(menu.best.recipeIds).toEqual(["a2", "a3", "a4"]);
  });

  it("staat een recept weer toe dat 29 dagen geleden is voorgesteld", () => {
    const recipes = [1, 2, 3, 4].map((n) => rec(`a${n}`, "a", [["x", 100]]));
    const menu = run(recipes, [{ weekOf: daysAgo(29), keuken: "z", recipeIds: ["a1"] }])!;

    expect(menu.best.recipeIds).toEqual(["a1", "a2", "a3"]);
  });

  it("slaat combinaties over waarvan een product ontbreekt, in plaats van te crashen", () => {
    const recipes = [
      rec("a1", "a", [["x", 100]]),
      rec("a2", "a", [["x", 100]]),
      rec("a3", "a", [["x", 100]]),
      rec("a4", "a", [["rare", 100]]),
    ];
    const catalog = catalogFor(["x", "rare"]);
    catalog.products.rare = [{ id: "rare-p", size: 200, price: 1, available: false }];

    const menu = run(recipes, [], catalog)!;

    expect(menu.best.recipeIds).toEqual(["a1", "a2", "a3"]);
    expect(menu.alternatives).toEqual([]);
  });

  it("geeft null als geen enkele combinatie een compleet mandje kan krijgen", () => {
    const recipes = [
      rec("a1", "a", [["x", 100]]),
      rec("a2", "a", [["x", 100]]),
      rec("a3", "a", [["rare", 100]]),
    ];
    const catalog = catalogFor(["x", "rare"]);
    catalog.products.rare = [{ id: "rare-p", size: 200, price: 1, available: false }];

    expect(run(recipes, [], catalog)).toBeNull();
  });

  it("probeert een andere keuken als de eerste geen compleet mandje kan krijgen", () => {
    const recipes = [
      rec("a1", "a", [["rare", 100]]),
      rec("a2", "a", [["rare", 100]]),
      rec("a3", "a", [["rare", 100]]),
      rec("b1", "b", [["x", 100]]),
      rec("b2", "b", [["x", 100]]),
      rec("b3", "b", [["x", 100]]),
    ];
    const catalog = catalogFor(["x", "rare"]);
    catalog.products.rare = [{ id: "rare-p", size: 200, price: 1, available: false }];

    const menu = run(recipes, [], catalog)!;

    expect(menu.keuken).toBe("b");
  });

  it("gooit nog steeds een fout voor een ingrediënt dat niet in de catalogus staat (dat is een datafout)", () => {
    const recipes = ["a1", "a2", "a3"].map((id) => rec(id, "a", [["onbekend", 100]]));

    expect(() => run(recipes, [], catalogFor(["x"]))).toThrow("onbekend");
  });
});

describe("selectWeek: keukenvoorkeur van de klant", () => {
  const recipes = [...five("a"), ...five("b"), ...five("c")];
  const kitchens = new Map(recipes.map((r) => [r.id, r.keuken]));
  const kitchensOf = (ids: string[]) => ids.map((id) => kitchens.get(id)!);
  const input = (cuisines?: string[], extra: Partial<Parameters<typeof selectWeek>[0]> = {}) => ({
    recipes,
    catalog: catalogFor(["x"]),
    history: [],
    stock: [],
    today: TODAY,
    cuisines,
    ...extra,
  });

  it("gebruikt met één gekozen keuken alleen recepten uit die keuken, ook de alternatieven", () => {
    const menu = selectWeek(input(["b"]))!;

    for (const combo of [menu.best, ...menu.alternatives]) {
      expect(new Set(kitchensOf(combo.recipeIds))).toEqual(new Set(["b"]));
    }
    expect(menu.keuken).toBe("b");
  });

  it("laat met twee gekozen keukens in elk menu beide keukens voorkomen", () => {
    const menu = selectWeek(input(["a", "c"]))!;

    expect(menu.keuken === "a en c" || menu.keuken === "c en a").toBe(true);
    for (const combo of [menu.best, ...menu.alternatives]) {
      const used = new Set(kitchensOf(combo.recipeIds));
      expect(used).toEqual(new Set(["a", "c"]));
    }
  });

  it("kiest bij twee keukens toch de goedkoopste combinatie van die twee, niet de eerste", () => {
    // x is duur in keuken a, y goedkoop in keuken c: de beste mix gebruikt zo veel mogelijk c.
    const mixed = [
      ...[1, 2, 3].map((n) => rec(`a${n}`, "a", [["x", 100]])),
      ...[1, 2, 3].map((n) => rec(`c${n}`, "c", [["y", 100]])),
    ];
    const catalog = catalogFor(["x", "y"], {}, 100, 1);
    catalog.products.x = [{ id: "x-p", size: 100, price: 5 }];
    catalog.products.y = [{ id: "y-p", size: 100, price: 1 }];

    const menu = selectWeek(input(["a", "c"], { recipes: mixed, catalog }))!;

    expect(menu.best.recipeIds).toEqual(["a1", "c1", "c2"]);
  });

  it("geeft null als de gekozen keuken te weinig recepten heeft, in plaats van een andere keuken te nemen", () => {
    const few = [...five("a"), rec("b1", "b", [["x", 100]]), rec("b2", "b", [["x", 100]])];

    expect(selectWeek(input(["b"], { recipes: few }))).toBeNull();
  });

  it("laat een kleine keuken weer toe uit de 4-wekenuitsluiting als er anders geen menu mogelijk is", () => {
    const history = [{ weekOf: daysAgo(7), keuken: "b", recipeIds: ["b1", "b2", "b3"] }];

    const menu = selectWeek(input(["b"], { history }))!;

    expect(menu.best.recipeIds).toHaveLength(3);
    expect(new Set(kitchensOf(menu.best.recipeIds))).toEqual(new Set(["b"]));
  });

  it("behandelt een lege lijst als geen voorkeur", () => {
    expect(selectWeek(input([]))!.best.recipeIds).toHaveLength(3);
  });

  it("weigert meer dan twee keukens of een dubbele keuken", () => {
    expect(() => selectWeek(input(["a", "b", "c"]))).toThrow(/hoogstens 2/);
    expect(() => selectWeek(input(["a", "a"]))).toThrow(/verschillend/);
  });
});

describe("selectWeek: historyDate", () => {
  it("meet de 4-wekenuitsluiting vanaf historyDate in plaats van vandaag", () => {
    const pool = [1, 2, 3, 4, 5, 6].map((n) => rec(`a${n}`, "a", [["x", 100]]));
    // a1-a3 zijn 28 dagen vóór historyDate voorgesteld, en 31 dagen vóór vandaag.
    const history = [{ weekOf: daysAgo(31), keuken: "a", recipeIds: ["a1", "a2", "a3"] }];
    const base = { recipes: pool, catalog: catalogFor(["x"]), history, stock: [], today: TODAY };

    expect(selectWeek(base)!.best.recipeIds).toEqual(["a1", "a2", "a3"]);
    expect(selectWeek({ ...base, historyDate: daysAgo(3) })!.best.recipeIds).toEqual(["a4", "a5", "a6"]);
  });
});

describe("rankOf", () => {
  it("rondt af op hele centen, zodat een float-som geen gelijke rangschikkingen uit elkaar trekt", () => {
    expect(rankOf(0.07, 1)).toBe(0.82);
    expect(rankOf(1.2, 0)).toBe(1.2);
  });
});

describe("selectWeek: volgorde van alternatieven", () => {
  it("zet de alternatieven op prijs, ook als een duurder verschillend alternatief eerst werd gekozen", () => {
    const price = (id: string, p: number) => ({ [id]: p });
    const prices: Record<string, number> = {
      ...price("i1", 1), ...price("i2", 1), ...price("i3", 1), ...price("i4", 1.2), ...price("i5", 1.25),
    };
    const recipes = Object.keys(prices).map((id) => rec(id, "k", [[id, 100]]));
    const catalog = catalogFor(Object.keys(prices), {}, 100, 1);
    for (const [id, p] of Object.entries(prices)) catalog.products[id] = [{ id: `${id}-p`, size: 100, price: p }];

    const menu = run(recipes, [], catalog)!;

    expect(menu.best.recipeIds).toEqual(["i1", "i2", "i3"]);
    const costs = menu.alternatives.map((c) => c.basket.score);
    expect(menu.alternatives).toHaveLength(2);
    expect(costs).toEqual([...costs].sort((a, b) => a - b));
  });
});

describe("cuisineLabel", () => {
  it("noemt de keuken met de meeste recepten eerst en voegt twee keukens samen met 'en'", () => {
    expect(cuisineLabel([rec("a1", "grieks", []), rec("a2", "grieks", []), rec("a3", "turks", [])])).toBe("grieks en turks");
    expect(cuisineLabel([rec("a1", "turks", []), rec("a2", "grieks", []), rec("a3", "grieks", [])])).toBe("grieks en turks");
    expect(cuisineLabel([rec("a1", "b", []), rec("a2", "a", [])])).toBe("a en b");
    expect(cuisineLabel([rec("a1", "a", []), rec("a2", "a", [])])).toBe("a");
  });
});

describe("evaluateCombo", () => {
  it("berekent het mandje van een gekozen combinatie, ook met voorraad", () => {
    const combo = evaluateCombo(
      five("a").slice(0, 3),
      catalogFor(["x"]),
      [{ ingredientId: "x", amountLeft: 100, purchasedOn: daysAgo(7) }],
      TODAY,
    );

    expect(combo.recipeIds).toEqual(["a1", "a2", "a3"]);
    expect(combo.remainingNeeds).toEqual({ x: 200 });
    expect(combo.coverage[0]).toMatchObject({ ingredientId: "x", covered: 100 });
  });

  it("gooit een NoProductsError als een ingrediënt geen leverbaar product heeft", () => {
    const catalog = catalogFor(["x"]);
    catalog.products.x = [{ id: "x-p", size: 200, price: 1, available: false }];

    expect(() => evaluateCombo(five("a").slice(0, 3), catalog, [], TODAY)).toThrow(NoProductsError);
  });
});

describe("selectWeek: aantal recepten per menu", () => {
  const pool = [...five("a"), ...five("b")];
  const withSize = (recipesPerMenu: number | undefined, recipes = pool) =>
    selectWeek({ recipes, catalog: catalogFor(["x"]), history: [], stock: [], today: TODAY, recipesPerMenu });

  it("kiest standaard 3 recepten", () => {
    expect(withSize(undefined)!.best.recipeIds).toHaveLength(3);
  });

  it("kiest het gevraagde aantal, van het minimum tot het maximum", () => {
    expect(MIN_RECIPES_PER_MENU).toBe(2);
    expect(MAX_RECIPES_PER_MENU).toBe(6);
    for (const size of [2, 4, 5, 6]) {
      const menu = withSize(size, [...five("a"), ...five("b"), ...five("c")])!;
      expect(menu.best.recipeIds, String(size)).toHaveLength(size);
      for (const alt of menu.alternatives) expect(alt.recipeIds, String(size)).toHaveLength(size);
    }
  });

  it("weigert een aantal buiten het bereik of een niet-geheel getal", () => {
    for (const bad of [0, 1, 7, 2.5, Number.NaN]) {
      expect(() => withSize(bad), String(bad)).toThrow("kies 2 tot 6 recepten");
    }
  });

  it("geeft geen menu als er te weinig recepten zijn voor het gevraagde aantal", () => {
    expect(withSize(6, five("a"))).toBeNull();
  });

  it("laat alternatieven bij grotere menu's meer overlap hebben dan bij 3 recepten, maar niet identiek zijn", () => {
    const menu = withSize(5, [...five("a"), ...five("b")])!;
    for (const alt of menu.alternatives) {
      expect([...alt.recipeIds].sort()).not.toEqual([...menu.best.recipeIds].sort());
    }
  });
});

describe("selectWeek: gerichte zoekmethode voor grote menu's", () => {
  // 3 keukens = 24 recepten: meer dan de grens voor volledig doorzoeken, dus dit gaat via de gerichte zoekmethode.
  const day = snapshotInfo().datum;
  const catalog = loadCatalog(day);
  const recipes = loadRecipes().filter((r) => ["grieks", "italiaans", "mexicaans"].includes(r.keuken));

  /** Alle groepen van `size` recepten met hoogstens 2 keukens, volledig doorgerekend. */
  function bestByBruteForce(size: number): number {
    let best = Infinity;
    const pick = (start: number, chosen: typeof recipes) => {
      if (chosen.length === size) {
        try {
          best = Math.min(best, evaluateCombo(chosen, catalog, [], day).basket.score);
        } catch (error) {
          if (!(error instanceof NoProductsError)) throw error;
        }
        return;
      }
      for (let i = start; i < recipes.length; i++) {
        const next = [...chosen, recipes[i]];
        if (new Set(next.map((r) => r.keuken)).size <= 2) pick(i + 1, next);
      }
    };
    pick(0, []);
    return best;
  }

  it("vindt bij 5 recepten even goedkoop als alles doorrekenen", () => {
    expect(recipes.length).toBeGreaterThan(20);
    const menu = selectWeek({ recipes, catalog, history: [], stock: [], today: day, recipesPerMenu: 5 })!;

    expect(menu.best.basket.score).toBeCloseTo(bestByBruteForce(5), 2);
  }, 60_000);

  it("geeft geen menu als er minder recepten zijn dan gevraagd, ook voor een grote pool", () => {
    const few = recipes.slice(0, 5);
    expect(selectWeek({ recipes: few, catalog, history: [], stock: [], today: day, recipesPerMenu: 6 })).toBeNull();
  });
});

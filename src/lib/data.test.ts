import { describe, expect, it } from "vitest";
import { settleStock, type StockEntry } from "./algorithm/pantry";
import { selectWeek, type HistoryEntry } from "./algorithm/select";
import type { Catalog } from "./algorithm/types";
import productsFile from "../../data/producten.json";
import { aggregateNeeds, planBasket } from "./algorithm/basket";
import { UNKNOWN_SEEN } from "./snapshot";
import { toCandidate, loadCatalog, loadIngredients, loadRecipes, loadReference, snapshotInfo } from "./data";

const MEAT_OR_FISH = ["kipfilet", "gehakt", "rookworst", "zalm"];

describe("receptendata", () => {
  const ingredients = loadIngredients();
  const recipes = loadRecipes();

  it("heeft unieke recept-id's", () => {
    const ids = recipes.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("verwijst alleen naar ingrediënten die in de catalogus staan", () => {
    const unknown = recipes.flatMap((r) =>
      r.ingredienten.filter((i) => !(i.id in ingredients)).map((i) => `${r.id}: ${i.id}`),
    );
    expect(unknown).toEqual([]);
  });

  it("geeft elk ingrediënt een geldige categorie", () => {
    const valid = ["vlees", "vis", "overig"];
    const bad = Object.entries(ingredients).filter(([, i]) => !valid.includes(i.categorie as string)).map(([id]) => id);
    expect(bad).toEqual([]);
  });

  it("heeft geen ingrediënten in de catalogus die nergens gebruikt worden", () => {
    const used = new Set(recipes.flatMap((r) => r.ingredienten.map((i) => i.id)));
    expect(Object.keys(ingredients).filter((id) => !used.has(id))).toEqual([]);
  });

  it("heeft per recept minstens 3 ingrediënten met positieve hoeveelheden", () => {
    for (const recipe of recipes) {
      expect(recipe.ingredienten.length, recipe.id).toBeGreaterThanOrEqual(3);
      for (const line of recipe.ingredienten) {
        expect(line.hoeveelheid, `${recipe.id}/${line.id}`).toBeGreaterThan(0);
      }
    }
  });

  it("heeft per keuken minstens 3 recepten", () => {
    const perKeuken = new Map<string, number>();
    for (const r of recipes) perKeuken.set(r.keuken, (perKeuken.get(r.keuken) ?? 0) + 1);
    for (const [keuken, count] of perKeuken) {
      expect(count, keuken).toBeGreaterThanOrEqual(3);
    }
  });

  it("klopt met de vegetarisch-vlag: geen vlees of vis betekent vegetarisch", () => {
    for (const recipe of recipes) {
      const hasMeat = recipe.ingredienten.some((i) => MEAT_OR_FISH.includes(i.id));
      expect(recipe.vegetarisch, recipe.id).toBe(!hasMeat);
    }
  });

  it("gebruikt in vegetarische recepten geen product dat vlees of vis in de naam heeft, want de planner mag elk staple-product kiezen", () => {
    const catalog = loadCatalog();
    const animal = /rund|kip|vlees|gehakt|varken|worst|zalm|vis\b|garnaal/i;
    const offenders = recipes
      .filter((r) => r.vegetarisch)
      .flatMap((r) => r.ingredienten.map((line) => ({ recipe: r.id, id: line.id })))
      .flatMap(({ recipe, id }) =>
        (catalog.products[id] ?? [])
          .filter((p) => p.primary !== false || catalog.ingredients[id].type === "staple")
          .filter((p) => animal.test(p.name ?? ""))
          .map((p) => `${recipe}: ${id} -> ${p.name}`),
      );
    expect(offenders).toEqual([]);
  });

  it("heeft geldige labels en een eenheid voor elk ingrediënt", () => {
    for (const [id, ingredient] of Object.entries(ingredients)) {
      expect(["staple", "bepalend"], id).toContain(ingredient.type);
      expect(["vers", "koelkast", "droog"], id).toContain(ingredient.houdbaarheid);
      expect(ingredient.eenheid.length, id).toBeGreaterThan(0);
    }
  });
});

describe("productdata (AH-snapshot)", () => {
  const catalog = loadCatalog();

  it("heeft voor elk ingrediënt minstens één kandidaatproduct", () => {
    const missing = Object.keys(catalog.ingredients).filter(
      (id) => (catalog.products[id] ?? []).length === 0,
    );
    expect(missing).toEqual([]);
  });

  it("heeft alleen producten voor ingrediënten die bestaan", () => {
    const unknown = Object.keys(catalog.products).filter((id) => !(id in catalog.ingredients));
    expect(unknown).toEqual([]);
  });

  it("heeft numerieke AH-product-id's, positieve maten en prijzen, en een bonusprijs onder de normale prijs", () => {
    for (const [ingredientId, products] of Object.entries(catalog.products)) {
      for (const p of products) {
        const where = `${ingredientId}/${p.id}`;
        expect(p.id, where).toMatch(/^\d+$/);
        expect(p.size, where).toBeGreaterThan(0);
        expect(p.price, where).toBeGreaterThan(0);
        if (p.bonusPrice !== undefined) {
          expect(p.bonusPrice, where).toBeGreaterThan(0);
          expect(p.bonusPrice, where).toBeLessThan(p.price);
        }
      }
    }
  });

  it("heeft unieke product-id's over alle ingrediënten heen", () => {
    const ids = Object.values(catalog.products).flatMap((list) => list.map((p) => p.id));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("zet primary:false alleen op bepalende ingrediënten, want bij staples wordt het genegeerd", () => {
    for (const [ingredientId, products] of Object.entries(catalog.products)) {
      if (catalog.ingredients[ingredientId].type === "bepalend") continue;
      expect(products.every((p) => p.primary !== false), ingredientId).toBe(true);
    }
  });

  it("behoudt de productnaam en het primary-veld in de catalogus", () => {
    const aubergine = catalog.products.aubergine.find((p) => p.id === "239244");
    expect(aubergine).toMatchObject({ name: "AH Biologisch Aubergine", primary: false });
  });

  it("geeft elk recept afzonderlijk een compleet mandje", () => {
    for (const recipe of loadRecipes()) {
      const basket = planBasket(aggregateNeeds([recipe]), catalog);
      expect(basket.cost, recipe.id).toBeGreaterThan(0);
    }
  });

  it("legt bij elke bonusprijs een einddatum vast", () => {
    const withBonus = Object.values(productsFile.producten as Record<string, Array<Record<string, unknown>>>)
      .flat()
      .filter((p) => p.bonusPrice !== undefined);
    for (const p of withBonus) {
      expect(p.bonusGeldigTot, String(p.id)).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(p.bonusGeldigVanaf, String(p.id)).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(String(p.bonusGeldigVanaf) <= String(p.bonusGeldigTot), String(p.id)).toBe(true);
    }
  });

  it("laat een verlopen bonus uit de catalogus vallen", () => {
    const expired = loadCatalog("2999-01-01");
    const anyBonus = Object.values(expired.products).flat().some((p) => p.bonusPrice !== undefined);
    expect(anyBonus).toBe(false);
  });

  it("kent de datum en bron van de prijssnapshot", () => {
    const info = snapshotInfo();
    expect(info.datum).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(info.bron.length).toBeGreaterThan(0);
  });

  it("behandelt een product zonder gezien als oud, niet als de oudste datum van de rest", () => {
    const base = { id: "1", naam: "X", size: 1, price: 1 };
    expect(toCandidate(base).seen).toBe(UNKNOWN_SEEN);
    expect(toCandidate({ ...base, gezien: "2026-11-01" }).seen).toBe("2026-11-01");
    expect(UNKNOWN_SEEN < "2000-01-01").toBe(true);
  });

  it("geeft elk product een gezien-datum en snapshotInfo is de oudste daarvan", () => {
    const dates = Object.values(catalog.products).flat().map((p) => p.seen);
    for (const date of dates) {
      expect(date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(date).not.toBe(UNKNOWN_SEEN);
    }
    expect(snapshotInfo().datum).toBe([...(dates as string[])].sort()[0]);
  });

  it("heeft per bepalend ingrediënt minstens één primair product", () => {
    for (const [id, ingredient] of Object.entries(catalog.ingredients)) {
      if (ingredient.type !== "bepalend") continue;
      const primary = (catalog.products[id] ?? []).filter((p) => p.primary !== false);
      expect(primary.length, id).toBeGreaterThan(0);
    }
  });
});

describe("algoritme op de echte pool", () => {
  const ingredients = loadIngredients();
  const recipes = loadRecipes();
  const catalog: Catalog = loadCatalog();

  const addDays = (iso: string, days: number) => {
    const d = new Date(`${iso}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
  };

  it("levert 12 weken achter elkaar een menu, met hoogstens 2 keukens, meestal wisselende keuken en zonder herhaling binnen 4 weken", () => {
    const history: HistoryEntry[] = [];
    let stock: StockEntry[] = [];
    const kitchens = new Map(recipes.map((r) => [r.id, r.keuken]));
    let sameKitchenAsBefore = 0;

    for (let week = 0; week < 12; week++) {
      const today = addDays("2026-10-09", week * 7);
      const menu = selectWeek({ recipes, catalog, history, stock, today });

      expect(menu, `week ${week}`).not.toBeNull();
      expect(menu!.best.recipeIds).toHaveLength(3);

      const used = new Set(menu!.best.recipeIds.map((id) => kitchens.get(id)));
      expect(used.size, `week ${week}`).toBeLessThanOrEqual(2);

      const previous = history[history.length - 1];
      if (previous) {
        const before = new Set(previous.recipeIds.map((id) => kitchens.get(id)));
        if ([...used].some((k) => before.has(k))) sameKitchenAsBefore++;
      }

      const recentIds = new Set(history.slice(-4).flatMap((h) => h.recipeIds));
      for (const id of menu!.best.recipeIds) {
        expect(recentIds.has(id), `week ${week}: ${id} herhaald`).toBe(false);
      }

      stock = settleStock(stock, menu!.best.coverage, menu!.best.basket, ingredients, today);
      history.push({ weekOf: today, keuken: menu!.keuken, recipeIds: menu!.best.recipeIds });
    }

    // Variatie is een voorkeur, geen regel: af en toe mag dezelfde keuken terugkomen als dat duidelijk goedkoper is.
    expect(sameKitchenAsBefore).toBeLessThanOrEqual(4);
  });
});

describe("referentieprijs", () => {
  it("heeft een positieve prijs per portie, een geldige datum, een bron en het aantal porties per box", () => {
    const reference = loadReference();

    expect(reference.prijsPerPortie).toBeGreaterThan(0);
    expect(reference.datum).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(reference.bron.length).toBeGreaterThan(0);
    expect(reference.portiesPerBox).toBe(6);
  });
});

describe("receptteksten", () => {
  const recipes = loadRecipes();
  const CLAIMS = /gezond|eiwitrijk|vetarm|glutenvrij|lactosevrij|allergeenvrij|suikervrij|koolhydraatarm|voedzaam|caloriearm|calorie|dieet|afvallen|verantwoord|superfood/i;
  const BRANDS = /albert heijn|\bAH\b|hellofresh|knorr|honig|maggi|old el paso|ketjap manis van/i;
  const MEAT = /\b(kip|kipfilet|gehakt|rundergehakt|zalm|rookworst|vlees|vis|spek|ham)\b/i;

  it("gebruikt alleen kleine letters, cijfers en streepjes in recept-id's, want ze staan in de URL", () => {
    for (const r of recipes) expect(r.id).toMatch(/^[a-z0-9-]+$/);
  });

  it("geeft elk recept een beschrijving, een tijd en 4 tot 6 stappen", () => {
    for (const r of recipes) {
      expect(typeof r.beschrijving, r.id).toBe("string");
      expect(r.beschrijving!.length, `${r.id} beschrijving`).toBeGreaterThanOrEqual(20);
      expect(r.beschrijving!.length, `${r.id} beschrijving`).toBeLessThanOrEqual(160);
      expect(Number.isInteger(r.tijd), `${r.id} tijd`).toBe(true);
      expect(r.tijd!, `${r.id} tijd`).toBeGreaterThanOrEqual(10);
      expect(r.tijd!, `${r.id} tijd`).toBeLessThanOrEqual(90);
      expect(r.stappen, r.id).toBeDefined();
      expect(r.stappen!.length, `${r.id} stappen`).toBeGreaterThanOrEqual(4);
      expect(r.stappen!.length, `${r.id} stappen`).toBeLessThanOrEqual(6);
    }
  });

  it("schrijft elke stap als nette zin van redelijke lengte", () => {
    for (const r of recipes) {
      for (const [i, stap] of r.stappen!.entries()) {
        const where = `${r.id} stap ${i + 1}`;
        expect(stap.trim(), where).toBe(stap);
        expect(stap.length, where).toBeGreaterThanOrEqual(15);
        expect(stap.length, where).toBeLessThanOrEqual(260);
        expect(stap, where).toMatch(/[.!)]$/);
        expect(stap, where).not.toMatch(/\.\.\.|…/);
      }
    }
  });

  it("bevat geen gezondheids-, dieet- of allergieclaims", () => {
    for (const r of recipes) {
      expect(`${r.beschrijving} ${r.stappen!.join(" ")}`, r.id).not.toMatch(CLAIMS);
    }
  });

  it("noemt geen merknamen", () => {
    for (const r of recipes) {
      expect(`${r.beschrijving} ${r.stappen!.join(" ")}`, r.id).not.toMatch(BRANDS);
    }
  });

  it("noemt in een vegetarisch recept geen vlees of vis", () => {
    for (const r of recipes.filter((x) => x.vegetarisch)) {
      expect(`${r.beschrijving} ${r.stappen!.join(" ")}`, r.id).not.toMatch(MEAT);
    }
  });

  it("zegt bij vlees en vis dat het helemaal gaar moet zijn", () => {
    for (const r of recipes.filter((x) => x.ingredienten.some((i) => ["kipfilet", "gehakt", "zalm"].includes(i.id)))) {
      expect(r.stappen!.join(" "), r.id).toMatch(/gaar|doorgebakken|geen rauw|geen roze/i);
    }
  });
});

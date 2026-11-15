import { beforeEach, describe, expect, it } from "vitest";
import type { Catalog, Ingredient, Recipe } from "../algorithm/types";
import { MemoryStore } from "../store/memory";
import { setCuisinePreference } from "./cuisines";
import { recomputeOption } from "./menu";
import { createCustomer, generateMenuFor, saveReview, type ServiceContext } from "./service";
import { getSwapSuggestions } from "./swap";
import type { Customer } from "./types";

const TODAY = "2026-10-09";
const daysAgo = (days: number) => {
  const d = new Date(`${TODAY}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
};
const ing = (naam: string): Ingredient => ({ naam, type: "staple", houdbaarheid: "droog", eenheid: "g" });
const rec = (id: string, lines: [string, number][]): Recipe => ({
  id,
  naam: id,
  keuken: "a",
  vegetarisch: true,
  ingredienten: lines.map(([lineId, hoeveelheid]) => ({ id: lineId, hoeveelheid })),
});

/** Pasta is het enige product dat veroudert; rijst en olie zijn gisteren gezien. */
const catalogWith = (pastaSeen: string, restSeen = daysAgo(1)): Catalog => ({
  ingredients: { rijst: ing("Rijst"), olie: ing("Olie"), pasta: ing("Pasta") },
  products: {
    rijst: [{ id: "101", name: "AH Rijst", size: 400, price: 1.0, seen: restSeen }],
    olie: [{ id: "102", name: "AH Olie", size: 250, price: 2.0, seen: restSeen }],
    pasta: [{ id: "103", name: "AH Pasta", size: 500, price: 1.0, seen: pastaSeen }],
  },
});
const recipes = [
  rec("a1", [["rijst", 200], ["olie", 20]]),
  rec("a2", [["rijst", 200], ["olie", 20]]),
  rec("a3", [["rijst", 200], ["olie", 20]]),
  rec("a4", [["rijst", 200], ["olie", 20]]),
  rec("s1", [["pasta", 100]]),
  rec("s2", [["pasta", 100], ["rijst", 50]]),
];
const ctxWith = (catalog: Catalog): ServiceContext => ({
  recipes,
  catalog,
  reference: { prijsPerPortie: 7.58, datum: "2026-09-29", bron: "test", portiesPerBox: 6 },
  today: TODAY,
  snapshotDate: daysAgo(1),
});
const fresh = ctxWith(catalogWith(daysAgo(1)));
const staleCtx = ctxWith(catalogWith(daysAgo(30)));

let store: MemoryStore;
let customer: Customer;
beforeEach(async () => {
  store = new MemoryStore();
  customer = await createCustomer(store, { naam: "Test", telefoon: "+31612345678", whatsappOptIn: true });
});

/** Een menu met drie opties, waarvan de tweede pasta (later te oud) bevat; `chosen` is de laatste. */
async function menuWithPastaOption(chosen: number) {
  const result = await generateMenuFor(store, customer.id, fresh);
  if (!result.ok) throw new Error(result.reason);
  const sets = [["a1", "a2", "a3"], ["a1", "a2", "s1"], ["a1", "a3", "a4"]];
  const menu = { ...result.menu, chosen, options: sets.map((ids) => recomputeOption(fresh, [], ids, [])) };
  await store.saveMenu(menu);
  return { token: result.token, menu };
}

describe("keuze van keuken met een oude optie", () => {
  it("laat de oude optie vallen en houdt de verse", async () => {
    const { token } = await menuWithPastaOption(0);

    const result = await setCuisinePreference(store, token, { cuisines: ["a"] }, staleCtx);

    if (!result.ok) throw new Error(result.reason);
    expect(result.menu.options.length).toBeGreaterThan(0);
    expect(result.menu.options.every((o) => o.priceDate === daysAgo(1))).toBe(true);
    expect(result.menu.snapshotDate).toBe(daysAgo(1));
  });

  it("weigert alleen als geen enkele optie vers is", async () => {
    const { token } = await menuWithPastaOption(0);
    const allOld = ctxWith(catalogWith(daysAgo(30), daysAgo(30)));

    const result = await setCuisinePreference(store, token, { cuisines: ["a"] }, allOld);

    expect(result).toEqual({ ok: false, reason: "prijzen verouderd" });
  });
});

describe("herprijzen met een oude niet-gekozen optie", () => {
  it("laat de oude optie vallen en houdt de keuze van de klant op hetzelfde menu", async () => {
    const { token } = await menuWithPastaOption(2);

    const result = await saveReview(store, token, { notInStock: [], rejected: [] }, staleCtx);

    if (!result.ok) throw new Error(result.reason);
    expect(result.menu.options.map((o) => o.recipeIds.join())).toEqual(["a1,a2,a3", "a1,a3,a4"]);
    expect(result.menu.chosen).toBe(1);
    expect(result.menu.options[result.menu.chosen].recipeIds).toEqual(["a1", "a3", "a4"]);
    expect(result.menu.snapshotDate).toBe(daysAgo(1));
  });

  it("weigert als het gekozen mandje zelf oud is", async () => {
    const { token } = await menuWithPastaOption(1);

    const result = await saveReview(store, token, { notInStock: [], rejected: [] }, staleCtx);

    expect(result).toEqual({ ok: false, reason: "prijzen verouderd" });
  });
});

describe("wisselen met oude alternatieven", () => {
  it("biedt geen recept aan waarvan het mandje een te oud product bevat, wel de verse", async () => {
    const { token } = await menuWithPastaOption(0);

    const result = await getSwapSuggestions(store, token, "a3", staleCtx);

    if (!result.ok) throw new Error(result.reason);
    const ids = result.suggestions.map((s) => s.recipeId);
    expect(ids).toContain("a4");
    expect(ids).not.toContain("s1");
    expect(ids).not.toContain("s2");
  });
});

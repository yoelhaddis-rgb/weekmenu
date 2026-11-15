import { describe, expect, it } from "vitest";
import { loadIngredients, loadRecipes } from "./data";
import { allowsRecipe } from "./diet";
import { MAX_AVOIDED, parseAvoided } from "./avoid";
import { getDemoMenu } from "./demo";
import { pairSavings, pickHref } from "./recipe-detail";
import { priceOwnPick } from "./pick";
import { swapHref, swapOptions } from "./swap";

const TODAY = "2026-10-06";
const ingredients = loadIngredients();
const recipes = loadRecipes();
const known = Object.keys(ingredients);
const uses = (id: string, ing: string) => recipes.find((r) => r.id === id)!.ingredienten.some((l) => l.id === ing);

describe("parseAvoided", () => {
  it("negeert onbekende en dubbele waarden, accepteert herhaald en komma-gescheiden", () => {
    expect(parseAvoided(["champignons", "nep", "champignons"], known)).toEqual(["champignons"]);
    expect(parseAvoided("champignons,ui", known)).toEqual(["champignons", "ui"]);
    expect(parseAvoided(["Champignons", " ui "], known)).toEqual(["champignons", "ui"]);
    expect(parseAvoided(["__proto__", "constructor", ""], known)).toEqual([]);
    expect(parseAvoided(undefined, known)).toEqual([]);
  });
  it("kapt af op drie", () => {
    expect(MAX_AVOIDED).toBe(3);
    expect(parseAvoided(["ui", "knoflook", "paprika", "feta", "zalm"], known)).toEqual(["ui", "knoflook", "paprika"]);
    expect(parseAvoided("ui,knoflook,paprika,feta", known)).toHaveLength(3);
  });
});

describe("uitgesloten ingrediënten", () => {
  const withMushroom = recipes.filter((r) => r.ingredienten.some((l) => l.id === "champignons"));
  it("allowsRecipe sluit recepten met het ingrediënt uit en combineert met dieet", () => {
    expect(withMushroom.length).toBeGreaterThan(0);
    for (const r of withMushroom) expect(allowsRecipe(r, ingredients, "alles", ["champignons"])).toBe(false);
    for (const r of recipes) if (!withMushroom.includes(r)) expect(allowsRecipe(r, ingredients, "alles", ["champignons"])).toBe(true);
    const meat = recipes.find((r) => r.ingredienten.some((l) => ingredients[l.id].categorie === "vlees") && !withMushroom.includes(r))!;
    expect(allowsRecipe(meat, ingredients, "alles", ["champignons"])).toBe(true);
    expect(allowsRecipe(meat, ingredients, "pescotarisch", ["champignons"])).toBe(false);
  });
  it("verrassen: geen recept met een uitgesloten ingrediënt, eigen cache-sleutel", () => {
    const plain = getDemoMenu([], TODAY, 3, 2, "alles", [])!;
    const menu = getDemoMenu([], TODAY, 3, 2, "alles", ["champignons", "ui"])!;
    expect(menu).not.toBe(plain);
    expect(menu).toBe(getDemoMenu([], TODAY, 3, 2, "alles", ["ui", "champignons"]));
    for (const o of menu.options) for (const id of o.recipeIds) { expect(uses(id, "champignons")).toBe(false); expect(uses(id, "ui")).toBe(false); }
  });
  it("combineert met pescotarisch", () => {
    const menu = getDemoMenu([], TODAY, 3, 2, "pescotarisch", ["champignons", "ui"])!;
    expect(menu).not.toBeNull();
    for (const o of menu.options) for (const id of o.recipeIds) {
      const r = recipes.find((x) => x.id === id)!;
      expect(allowsRecipe(r, ingredients, "pescotarisch", ["champignons", "ui"])).toBe(true);
    }
  });
  it("te weinig recepten geeft null (de pagina meldt dat met het filter erbij)", () => {
    const heavy = ["ui", "knoflook", "tomaten"];
    expect(recipes.filter((r) => allowsRecipe(r, ingredients, "alles", heavy)).length).toBeLessThan(recipes.length);
    expect(getDemoMenu([], TODAY, 6, 2, "vegetarisch", heavy)).toBeNull();
  });
  it("wisselen toont geen recept met het ingrediënt", () => {
    const a = recipes.find((r) => !uses(r.id, "champignons"))!.id;
    const b = recipes.find((r) => r.id !== a && !uses(r.id, "champignons"))!.id;
    const res = swapOptions([a, b], a, TODAY, 2, "alles", ["champignons"])!;
    expect(res.options.length).toBeGreaterThan(0);
    for (const o of res.options) expect(uses(o.recipeId, "champignons")).toBe(false);
    expect(swapOptions([a, b], a, TODAY, 2)!.options.some((o) => uses(o.recipeId, "champignons"))).toBe(true);
  });
  it("past erbij: geen recept met het ingrediënt, cache gescheiden", () => {
    const base = recipes.find((r) => !uses(r.id, "champignons"))!.id;
    const all = pairSavings(base, TODAY, 50, [], 2, "alles", []);
    const filtered = pairSavings(base, TODAY, 50, [], 2, "alles", ["champignons"]);
    // Zonder filter zit er een champignonrecept tussen; anders bewijst deze test niets over de cache.
    expect(all.some((p) => uses(p.recipeId, "champignons"))).toBe(true);
    for (const p of filtered) expect(uses(p.recipeId, "champignons")).toBe(false);
    expect(filtered.length).toBeLessThanOrEqual(all.length);
    // volgorde van aanroepen maakt niet uit
    expect(pairSavings(base, TODAY, 50, [], 2, "alles", [])).toEqual(all);
  });
  it("eigen keuze met uitgesloten ingrediënt geeft null", () => {
    const [a, b] = recipes.filter((r) => !uses(r.id, "champignons")).map((r) => r.id);
    const c = withMushroom[0].id;
    expect(priceOwnPick([a, b], TODAY, 2, "alles", ["champignons"])).not.toBeNull();
    expect(priceOwnPick([a, c], TODAY, 2, "alles", [])).not.toBeNull();
    expect(priceOwnPick([a, c], TODAY, 2, "alles", ["champignons"])).toBeNull();
  });
});

describe("links bewaren de uitsluitingen", () => {
  it("pickHref en swapHref", () => {
    const q = new URL(pickHref("/demo/kies", ["a", "b"], 2, "alles", ["ui", "feta"]), "http://l").searchParams;
    expect(q.getAll("niet")).toEqual(["ui", "feta"]);
    expect(pickHref("/demo/kies", [], 2, "alles", [])).toBe("/demo/kies");
    const s = new URL(swapHref(["a", "b"], "a", 2, { avoid: ["ui"], diet: "vegetarisch" }), "http://l").searchParams;
    expect(s.getAll("niet")).toEqual(["ui"]);
    expect(s.get("dieet")).toBe("vegetarisch");
  });
});

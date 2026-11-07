import { describe, expect, it } from "vitest";
import { filterRecipes, kitchenCounts, toggleSelection, visibleIdsChanged } from "./browse";

const recipes = [
  { id: "a", keuken: "italiaans", vegetarisch: true },
  { id: "b", keuken: "italiaans", vegetarisch: false },
  { id: "c", keuken: "grieks", vegetarisch: true },
  { id: "d", keuken: "turks", vegetarisch: false },
];

describe("filterRecipes", () => {
  it("geeft alles zonder filter, in dezelfde volgorde", () => {
    expect(filterRecipes(recipes, { keuken: null, vegetarisch: false }).map((r) => r.id)).toEqual(["a", "b", "c", "d"]);
  });

  it("filtert op keuken", () => {
    expect(filterRecipes(recipes, { keuken: "italiaans", vegetarisch: false }).map((r) => r.id)).toEqual(["a", "b"]);
  });

  it("filtert op vegetarisch", () => {
    expect(filterRecipes(recipes, { keuken: null, vegetarisch: true }).map((r) => r.id)).toEqual(["a", "c"]);
  });

  it("combineert keuken en vegetarisch", () => {
    expect(filterRecipes(recipes, { keuken: "italiaans", vegetarisch: true }).map((r) => r.id)).toEqual(["a"]);
  });

  it("geeft niets bij een onbekende keuken", () => {
    expect(filterRecipes(recipes, { keuken: "frans", vegetarisch: false })).toEqual([]);
  });
});

describe("kitchenCounts", () => {
  it("telt per keuken, alfabetisch", () => {
    expect(kitchenCounts(recipes, false)).toEqual([
      { keuken: "grieks", count: 1 },
      { keuken: "italiaans", count: 2 },
      { keuken: "turks", count: 1 },
    ]);
  });

  it("telt alleen vegetarische recepten als dat filter aan staat, en houdt keukens zonder aanbod met 0", () => {
    expect(kitchenCounts(recipes, true)).toEqual([
      { keuken: "grieks", count: 1 },
      { keuken: "italiaans", count: 1 },
      { keuken: "turks", count: 0 },
    ]);
  });
});

describe("toggleSelection", () => {
  it("voegt een gerecht toe aan het eind", () => {
    expect(toggleSelection(["a"], "b")).toEqual({ ids: ["a", "b"], full: false });
  });

  it("haalt een gekozen gerecht weer weg", () => {
    expect(toggleSelection(["a", "b", "c"], "b")).toEqual({ ids: ["a", "c"], full: false });
  });

  it("voegt niets toe als de keuze vol zit en meldt dat", () => {
    const full = ["1", "2", "3", "4", "5", "6"];
    expect(toggleSelection(full, "7")).toEqual({ ids: full, full: true });
  });

  it("laat een volle keuze wel toe dat je er een weghaalt", () => {
    const full = ["1", "2", "3", "4", "5", "6"];
    expect(toggleSelection(full, "3")).toEqual({ ids: ["1", "2", "4", "5", "6"], full: false });
  });

  it("gebruikt een eigen maximum en verandert de invoer niet", () => {
    const input = ["a", "b"];
    expect(toggleSelection(input, "c", 2)).toEqual({ ids: ["a", "b"], full: true });
    expect(input).toEqual(["a", "b"]);
  });
});

describe("visibleIdsChanged", () => {
  it("is onwaar als dezelfde gerechten in dezelfde volgorde zichtbaar blijven", () => {
    expect(visibleIdsChanged(["a", "b"], ["a", "b"])).toBe(false);
    expect(visibleIdsChanged([], [])).toBe(false);
  });

  it("is waar bij een ander aantal, andere gerechten of een andere volgorde", () => {
    expect(visibleIdsChanged(["a", "b"], ["a"])).toBe(true);
    expect(visibleIdsChanged(["a"], ["a", "b"])).toBe(true);
    expect(visibleIdsChanged(["a", "b"], ["a", "c"])).toBe(true);
    expect(visibleIdsChanged(["a", "b"], ["b", "a"])).toBe(true);
  });
});

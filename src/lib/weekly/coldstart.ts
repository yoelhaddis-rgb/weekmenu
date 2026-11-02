import { WHOLE_UNITS, type StockEntry } from "../algorithm/pantry";
import type { Catalog, Ingredient, Recipe } from "../algorithm/types";

const DEFAULT_LIMIT = 12;

/** Houdbare staples die in de meeste recepten voorkomen: de ingrediënten waar een nieuwe klant het vaakst "ja" op zegt. */
export function coldStartChecklist(
  recipes: Recipe[],
  ingredients: Record<string, Ingredient>,
  limit: number = DEFAULT_LIMIT,
): string[] {
  const usage = new Map<string, number>();
  for (const recipe of recipes) {
    for (const id of new Set(recipe.ingredienten.map((line) => line.id))) {
      const ingredient = ingredients[id];
      if (!ingredient || ingredient.type !== "staple" || ingredient.houdbaarheid === "vers") continue;
      usage.set(id, (usage.get(id) ?? 0) + 1);
    }
  }
  return [...usage]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([id]) => id);
}

/** Zet de aangevinkte staples om naar voorraad: we nemen aan dat de klant een hele, grootste verpakking heeft. */
export function stockFromChecklist(
  haveIds: string[],
  catalog: Catalog,
  today: string,
): StockEntry[] {
  const entries: StockEntry[] = [];
  for (const id of new Set(haveIds)) {
    const ingredient = catalog.ingredients[id];
    const candidates = catalog.products[id] ?? [];
    if (!ingredient || ingredient.houdbaarheid === "vers" || candidates.length === 0) continue;
    const largest = Math.max(...candidates.map((p) => p.size));
    const amountLeft = WHOLE_UNITS.has(ingredient.eenheid) ? Math.floor(largest) : largest;
    if (amountLeft > 0) entries.push({ ingredientId: id, amountLeft, purchasedOn: today });
  }
  return entries;
}

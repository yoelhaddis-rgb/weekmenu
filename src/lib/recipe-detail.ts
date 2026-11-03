import { MAX_RECIPES_PER_MENU } from "./algorithm/select";
import type { Ingredient, Recipe } from "./algorithm/types";
import { todayInAmsterdam } from "./context";
import { loadRecipes } from "./data";
import { demoContext, plainName } from "./demo";
import { recomputeOption } from "./weekly/menu";

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Een gerecht moet zoveel schelen in een mandje met een ander gerecht, voordat we het "past goed erbij" noemen. */
export const MIN_PAIR_SAVING = 0.5;
const MAX_PAIRS = 3;

/** Een pad met de gekozen recepten als `r`-parameters erachter, zodat de keuze bewaard blijft tussen pagina's. */
export function pickHref(path: string, recipeIds: string[]): string {
  if (recipeIds.length === 0) return path;
  return `${path}?${recipeIds.map((id) => `r=${encodeURIComponent(id)}`).join("&")}`;
}

/** Het recept-id uit de URL: alleen een bekend id, anders null. De waarde komt van een bezoeker. */
export function parseRecipeId(raw: string | string[] | undefined, recipeIds: string[]): string | null {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return value !== undefined && recipeIds.includes(value) ? value : null;
}

function basketCost(recipeIds: string[], today: string): number {
  return recomputeOption(demoContext(today), [], recipeIds, []).cost;
}

const aloneCache = new Map<string, number>();
const pairCache = new Map<string, PairSaving[]>();
let cacheDay = "";

function freshCaches(today: string) {
  // Prijzen en bonussen wisselen per dag.
  if (today !== cacheDay) {
    aloneCache.clear();
    pairCache.clear();
    cacheDay = today;
  }
}

/** Wat het mandje kost als je alleen dit gerecht kookt, in euro; null bij een onbekend recept. */
export function recipeAloneCost(recipeId: string, today: string = todayInAmsterdam()): number | null {
  if (!loadRecipes().some((r) => r.id === recipeId)) return null;
  freshCaches(today);
  if (!aloneCache.has(recipeId)) aloneCache.set(recipeId, basketCost([recipeId], today));
  return aloneCache.get(recipeId)!;
}

/**
 * Wat dit gerecht extra kost bovenop de andere gekozen gerechten: het verschil tussen het mandje met en zonder dit
 * gerecht. Door gedeelde verpakkingen is dat vaak minder dan wat het alleen kost. Het gerecht zelf, dubbelen en
 * onbekende ids in de keuze tellen niet mee.
 */
export function marginalCost(recipeId: string, selection: string[], today: string = todayInAmsterdam()): number | null {
  const alone = recipeAloneCost(recipeId, today);
  if (alone === null) return null;
  const known = new Set(loadRecipes().map((r) => r.id));
  const others = [...new Set(selection)].filter((id) => id !== recipeId && known.has(id)).slice(0, MAX_RECIPES_PER_MENU - 1);
  if (others.length === 0) return alone;
  return Math.max(0, round2(basketCost([...others, recipeId], today) - basketCost(others, today)));
}

export interface PairSaving {
  recipeId: string;
  /** Hoeveel het andere gerecht minder kost als je het naast dit gerecht kookt, in euro. */
  saving: number;
}

/**
 * De gerechten die het goedkoopst bij dit gerecht passen doordat ze verpakkingen delen, het meeste voordeel eerst.
 * Gerechten in `exclude` (bijvoorbeeld wat de bezoeker al koos) slaan we over; de lijst vult aan met de volgende beste.
 */
export function pairSavings(
  recipeId: string,
  today: string = todayInAmsterdam(),
  limit: number = MAX_PAIRS,
  exclude: string[] = [],
): PairSaving[] {
  if (recipeAloneCost(recipeId, today) === null) return [];
  freshCaches(today);
  let all = pairCache.get(recipeId);
  if (!all) {
    all = loadRecipes()
      .filter((r) => r.id !== recipeId)
      .map((r) => ({ recipeId: r.id, saving: round2(recipeAloneCost(r.id, today)! - marginalCost(r.id, [recipeId], today)!) }))
      .filter((p) => p.saving >= MIN_PAIR_SAVING)
      .sort((a, b) => b.saving - a.saving || a.recipeId.localeCompare(b.recipeId));
    pairCache.set(recipeId, all);
  }
  const skip = new Set(exclude);
  return all.filter((p) => !skip.has(p.recipeId)).slice(0, limit);
}

/** De ingrediënten (leesbare namen) die dit gerecht deelt met de andere gerechten, in de volgorde van het recept. */
export function sharedIngredients(recipe: Recipe, others: Recipe[], ingredients: Record<string, Ingredient>): string[] {
  const used = new Set(others.filter((o) => o.id !== recipe.id).flatMap((o) => o.ingredienten.map((line) => line.id)));
  return recipe.ingredienten
    .filter((line) => used.has(line.id) && ingredients[line.id])
    .map((line) => plainName(ingredients[line.id]).replace(/\s*\([^)]*\)\s*$/, ""));
}

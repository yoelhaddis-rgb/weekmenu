import { todayInAmsterdam } from "./context";
import { loadIngredients, loadRecipes } from "./data";
import { allowsRecipe, type Diet } from "./diet";
import { avoidParts } from "./avoid";
import { priceSummary } from "./pick";
import { oldestDate } from "./snapshot";
import { DEFAULT_PERSONS, MAX_PERSONS, MIN_PERSONS } from "./persons";

const round2 = (n: number) => Math.round(n * 100) / 100;

export interface SwapOption {
  recipeId: string;
  /** Wat het hele mandje kost met dit gerecht in plaats van het oude, in euro. */
  cost: number;
  /** Het verschil met het huidige mandje: plus is duurder, min is goedkoper. */
  delta: number;
}

export interface SwapResult {
  /** Wat het huidige mandje kost, in euro. */
  currentCost: number;
  /** Prijsdatum van de getoonde mandjes: de oudste van het huidige mandje en alle alternatieven. */
  priceDate: string;
  /** Alle gerechten die er nog niet in zitten, het goedkoopste (grootste besparing) eerst. */
  options: SwapOption[];
}

/** De keuze met `oldId` vervangen door `newId`, op dezelfde plek. De invoer blijft ongewijzigd. */
export function replaceAt(ids: string[], oldId: string, newId: string): string[] {
  return ids.map((id) => (id === oldId ? newId : id));
}

/** De keuken uit de querystring: alleen een aangeboden keuken, anders undefined (alle keukens). De waarde komt van een bezoeker. */
export function pickKitchen(raw: string | string[] | undefined, kitchens: string[]): string | undefined {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return value !== undefined && kitchens.includes(value) ? value : undefined;
}

/**
 * De alternatieven voor één gerecht uit de keuze. Elk alternatief krijgt de prijs van het hele mandje mét dat gerecht
 * en het verschil met nu; dat verschil is niet de prijs van het gerecht alleen, want gedeelde verpakkingen tellen mee.
 * Null bij een ongeldige keuze: dubbele of onbekende gerechten, te vervangen gerecht niet in de keuze, of een keuze
 * van minder dan twee gerechten.
 */
export function swapOptions(
  currentIds: string[],
  replaceId: string,
  today: string = todayInAmsterdam(),
  persons: number = DEFAULT_PERSONS,
  diet: Diet = "alles",
  avoid: string[] = [],
): SwapResult | null {
  if (!Number.isInteger(persons) || persons < MIN_PERSONS || persons > MAX_PERSONS) return null;
  if (currentIds.length < 2 || !currentIds.includes(replaceId)) return null;
  const current = priceSummary(currentIds, today, persons);
  if (!current) return null;

  const options: SwapOption[] = [];
  const dates = [current.priceDate];
  const ingredients = loadIngredients();
  for (const recipe of loadRecipes()) {
    if (currentIds.includes(recipe.id)) continue;
    if (!allowsRecipe(recipe, ingredients, diet, avoid)) continue;
    const swapped = replaceAt(currentIds, replaceId, recipe.id);
    const priced = priceSummary(swapped, today, persons);
    if (!priced) continue;
    dates.push(priced.priceDate);
    options.push({ recipeId: recipe.id, cost: priced.cost, delta: round2(priced.cost - current.cost) });
  }
  options.sort((a, b) => a.delta - b.delta);
  return { currentCost: current.cost, priceDate: oldestDate(dates, current.priceDate), options };
}

/** De link naar het wisselscherm: de keuze, welk gerecht je wilt vervangen, en eventueel een keuken om te bekijken. */
export function swapHref(
  currentIds: string[],
  replaceId: string,
  persons: number = DEFAULT_PERSONS,
  options: { kitchen?: string; diet?: Diet; avoid?: string[] } = {},
): string {
  const { kitchen, diet = "alles", avoid = [] } = options;
  const parts = currentIds.map((id) => `r=${encodeURIComponent(id)}`);
  parts.push(`v=${encodeURIComponent(replaceId)}`);
  if (kitchen) parts.push(`k=${encodeURIComponent(kitchen)}`);
  if (persons !== DEFAULT_PERSONS) parts.push(`p=${persons}`);
  if (diet !== "alles") parts.push(`dieet=${diet}`);
  parts.push(...avoidParts(avoid));
  return `/demo/wissel?${parts.join("&")}`;
}

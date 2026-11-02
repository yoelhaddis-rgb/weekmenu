import { daysBetween } from "./dates";
import type { Basket, Ingredient } from "./types";

export interface StockEntry {
  ingredientId: string;
  amountLeft: number;
  /** ISO-datum (YYYY-MM-DD) waarop dit is geadviseerd/gekocht. */
  purchasedOn: string;
}

export interface Coverage {
  ingredientId: string;
  /** Hoeveel van de behoefte is gedekt door voorraad. */
  covered: number;
  /** Aandeel van de cooldown dat is verstreken voor de oudste gebruikte voorraad (0 tot 1). */
  elapsedFraction: number;
}

export const COOLDOWN_DAGEN = { vers: 0, koelkast: 14, droog: 90 } as const;

const EPS = 1e-9;
/** Blikken en zakjes zijn pas voorraad als ze nog heel en ongeopend zijn. */
export const WHOLE_UNITS = new Set(["blik", "zakje"]);

const keepsLonger = (ingredient: Ingredient | undefined) =>
  ingredient !== undefined && ingredient.houdbaarheid !== "vers";

/** Voorraad telt van dag 0 tot de cooldown: op de cooldown-dag zelf is die verlopen. Toekomstige aankopen tellen niet. */
const isUsable = (
  entry: StockEntry,
  ingredient: Ingredient | undefined,
  today: string,
) => {
  if (!keepsLonger(ingredient)) return false;
  const age = daysBetween(entry.purchasedOn, today);
  return age >= 0 && age < COOLDOWN_DAGEN[ingredient!.houdbaarheid];
};

const wholeUnitsOnly = (ingredient: Ingredient, amount: number) =>
  WHOLE_UNITS.has(ingredient.eenheid) ? Math.floor(amount + EPS) : amount;

const oldestFirst = (a: StockEntry, b: StockEntry) =>
  a.purchasedOn.localeCompare(b.purchasedOn);

/** Trekt voorraad (binnen de cooldown, oudste eerst) af van de behoefte. */
export function applyStock(
  needs: Record<string, number>,
  stock: StockEntry[],
  ingredients: Record<string, Ingredient>,
  today: string,
): { remainingNeeds: Record<string, number>; coverage: Coverage[] } {
  const remainingNeeds: Record<string, number> = {};
  const coverage: Coverage[] = [];

  for (const [ingredientId, need] of Object.entries(needs)) {
    const ingredient = ingredients[ingredientId];
    const usable = stock
      .filter((e) => e.ingredientId === ingredientId && isUsable(e, ingredient, today))
      .sort(oldestFirst);
    const available = usable.reduce((sum, e) => sum + e.amountLeft, 0);
    const covered = Math.min(need, available);

    if (covered > EPS) {
      const cooldown = COOLDOWN_DAGEN[ingredient.houdbaarheid];
      coverage.push({
        ingredientId,
        covered,
        elapsedFraction: daysBetween(usable[0].purchasedOn, today) / cooldown,
      });
    }
    if (need - covered > EPS) remainingNeeds[ingredientId] = need - covered;
  }

  return { remainingNeeds, coverage };
}

/** Werkt de voorraad bij na een week: gebruikte voorraad eraf, restant van nieuwe aankopen erbij. */
export function settleStock(
  stock: StockEntry[],
  coverage: Coverage[],
  basket: Basket,
  ingredients: Record<string, Ingredient>,
  today: string,
): StockEntry[] {
  const next = stock
    .filter((e) => isUsable(e, ingredients[e.ingredientId], today))
    .map((e) => ({ ...e }))
    .sort(oldestFirst);

  for (const { ingredientId, covered } of coverage) {
    let toConsume = covered;
    for (const entry of next) {
      if (entry.ingredientId !== ingredientId || toConsume <= EPS) continue;
      const used = Math.min(entry.amountLeft, toConsume);
      entry.amountLeft -= used;
      toConsume -= used;
    }
  }

  const result = next
    .map((e) => ({ ...e, amountLeft: wholeUnitsOnly(ingredients[e.ingredientId], e.amountLeft) }))
    .filter((e) => e.amountLeft > EPS);

  for (const line of basket.lines) {
    const ingredient = ingredients[line.ingredientId];
    if (!keepsLonger(ingredient)) continue;
    const leftover = wholeUnitsOnly(ingredient, line.plan.waste);
    if (leftover > EPS) {
      result.push({ ingredientId: line.ingredientId, amountLeft: leftover, purchasedOn: today });
    }
  }

  return result;
}

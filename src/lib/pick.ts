import { allowsRecipe, type Diet } from "./diet";
import {
  MAX_RECIPES_PER_MENU,
  MIN_RECIPES_PER_MENU,
} from "./algorithm/select";
import { NoProductsError } from "./algorithm/basket";
import type { BasketLine, Houdbaarheid, Ingredient } from "./algorithm/types";
import { todayInAmsterdam } from "./context";
import { demoContext, getDemoMenu, plainName, quantityText } from "./demo";
import { DEFAULT_PERSONS } from "./persons";
import { oldestDate } from "./snapshot";
import { recomputeOption, UnknownRecipeError } from "./weekly/menu";
import type { MenuOption } from "./weekly/types";

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Leest de zelfgekozen recepten uit de querystring: alleen bekende, zonder dubbelen, in de volgorde van de aanvraag
 * en hoogstens zes. De waarde komt van een bezoeker.
 */
export function parsePickedIds(raw: string | string[] | undefined, recipeIds: string[]): string[] {
  const values = raw === undefined ? [] : Array.isArray(raw) ? raw : [raw];
  const known = new Set(recipeIds);
  const picked: string[] = [];
  for (const value of values) {
    if (picked.length >= MAX_RECIPES_PER_MENU) break;
    if (known.has(value) && !picked.includes(value)) picked.push(value);
  }
  return picked;
}

export interface OwnPick {
  /** Het mandje voor precies de gekozen recepten. */
  pick: MenuOption;
  /** De voordeligste mix met hetzelfde aantal recepten (hoogstens twee keukens). */
  cheapest: MenuOption;
  /** Wat de eigen keuze meer kost dan onze voordeligste mix, in euro; nooit negatief. */
  extra: number;
  /** Uit hoeveel keukens de eigen keuze komt; onze mix gebruikt er hoogstens twee. */
  keukens: number;
}

/** Wat de eigen keuze meer kost dan de voordeligste mix; een goedkopere keuze geeft nul, geen negatief bedrag. */
export function extraCost(pickCost: number, cheapestCost: number): number {
  return Math.max(0, round2(pickCost - cheapestCost));
}

/**
 * Prijst de gekozen recepten en zet ze naast onze voordeligste mix met evenveel recepten, zodat de bezoeker ziet wat
 * de vrije keuze kost. Onze mix is de beste volgens het algoritme (kosten plus een afvalstraf, hoogstens twee keukens),
 * niet bewezen de allergoedkoopste; daarom noemt de pagina hem "onze voordeligste mix". Is de eigen keuze goedkoper,
 * dan rekenen we geen meerprijs. Geeft null bij een ongeldige keuze: te weinig, te veel, dubbele of onbekende recepten.
 */
export function priceOwnPick(recipeIds: string[], today: string = todayInAmsterdam(), persons: number = DEFAULT_PERSONS, diet: Diet = "alles", avoid: string[] = []): OwnPick | null {
  if (recipeIds.length < MIN_RECIPES_PER_MENU || recipeIds.length > MAX_RECIPES_PER_MENU) return null;
  if (new Set(recipeIds).size !== recipeIds.length) return null;
  const cheapest = getDemoMenu([], today, recipeIds.length, persons, diet, avoid)?.options[0];
  if (!cheapest) return null;
  const ctx = demoContext(today, persons);
  if (recipeIds.some(id => !ctx.recipes.some(r => r.id === id && allowsRecipe(r, ctx.catalog.ingredients, diet, avoid)))) return null;
  try {
    const pick = recomputeOption(ctx, [], recipeIds, []);
    const keukens = new Set(recipeIds.map((id) => ctx.recipes.find((r) => r.id === id)?.keuken)).size;
    return { pick, cheapest, extra: extraCost(pick.cost, cheapest.cost), keukens };
  } catch (error) {
    if (error instanceof UnknownRecipeError || error instanceof NoProductsError) return null;
    throw error;
  }
}

export interface PriceSummary {
  count: number;
  /** Kosten van het mandje in euro. */
  cost: number;
  /** Per portie. */
  perPortion: number;
  /** Prijsdatum van dit mandje: de oudste uitleesdatum van de producten erin. */
  priceDate: string;
}

/**
 * De korte prijsopgave voor de balk onderaan het keuzescherm: werkt al bij één gerecht (dan zonder vergelijking).
 * Null bij geen keuze, meer dan zes, dubbele of onbekende gerechten.
 */
export function priceSummary(recipeIds: string[], today: string = todayInAmsterdam(), persons: number = DEFAULT_PERSONS): PriceSummary | null {
  if (recipeIds.length < 1 || recipeIds.length > MAX_RECIPES_PER_MENU) return null;
  if (new Set(recipeIds).size !== recipeIds.length) return null;
  try {
    const ctx = demoContext(today, persons);
    const { cost, priceDate } = recomputeOption(ctx, [], recipeIds, []);
    return { count: recipeIds.length, cost, perPortion: round2(cost / (recipeIds.length * persons)), priceDate: priceDate ?? ctx.snapshotDate };
  } catch (error) {
    if (error instanceof UnknownRecipeError || error instanceof NoProductsError) return null;
    throw error;
  }
}

/** Een indicatie per soort, geen bewaaradvies en geen termijn: de verpakking is leidend. */
export const SHELF_NOTE: Record<Houdbaarheid, string> = {
  vers: "snel opmaken",
  koelkast: "meestal een tijd houdbaar",
  droog: "meestal lang houdbaar",
};

export interface Leftover {
  ingredientId: string;
  naam: string;
  /** Bijvoorbeeld "150 ml kookroom". */
  tekst: string;
  houdbaarheid: Houdbaarheid;
}

const SHELF_ORDER: Houdbaarheid[] = ["vers", "koelkast", "droog"];

/**
 * Wat er na het koken overblijft doordat je hele verpakkingen koopt, vers eerst zodat de bezoeker weet wat snel op moet.
 * Regels voor hetzelfde ingrediënt tellen we op; ingrediënten die we niet kennen laten we weg.
 */
export function leftovers(lines: BasketLine[], ingredients: Record<string, Ingredient>): Leftover[] {
  const totals = new Map<string, number>();
  for (const line of lines) totals.set(line.ingredientId, (totals.get(line.ingredientId) ?? 0) + line.plan.waste);

  const result: Leftover[] = [];
  for (const [ingredientId, waste] of totals) {
    const ingredient = ingredients[ingredientId];
    const amount = round2(waste);
    if (!ingredient || amount <= 0) continue;
    result.push({
      ingredientId,
      naam: plainName(ingredient),
      tekst: quantityText(amount, ingredient),
      houdbaarheid: ingredient.houdbaarheid,
    });
  }
  return result.sort((a, b) => SHELF_ORDER.indexOf(a.houdbaarheid) - SHELF_ORDER.indexOf(b.houdbaarheid));
}

/** De prijsdatum van wat het keuzescherm toont: het mandje van de huidige keuze; zonder (geldige) keuze die van de catalogus. */
export function selectionPriceDate(recipeIds: string[], persons: number = DEFAULT_PERSONS): string {
  return priceSummary(recipeIds, undefined, persons)?.priceDate ?? demoContext(undefined, persons).snapshotDate;
}

/**
 * De prijsdatum van een receptpagina: de oudste van de mandjes die de pagina noemt (het recept alleen, bovenop de
 * gekozen gerechten, en met elk van de getoonde partners).
 */
export function recipePriceDate(recipeId: string, selection: string[], pairIds: string[], persons: number = DEFAULT_PERSONS): string {
  const others = [...new Set(selection)].filter((id) => id !== recipeId).slice(0, MAX_RECIPES_PER_MENU - 1);
  const sets = [[recipeId], ...(others.length > 0 ? [[...others, recipeId]] : []), ...pairIds.map((id) => [recipeId, id])];
  const dates = sets.flatMap((ids) => {
    const date = priceSummary(ids, undefined, persons)?.priceDate;
    return date === undefined ? [] : [date];
  });
  return oldestDate(dates, demoContext(undefined, persons).snapshotDate);
}

import {
  MAX_RECIPES_PER_MENU,
  MIN_RECIPES_PER_MENU,
} from "./algorithm/select";
import type { BasketLine, Houdbaarheid, Ingredient } from "./algorithm/types";
import { todayInAmsterdam } from "./context";
import { demoContext, getDemoMenu, plainName, quantityText } from "./demo";
import { recomputeOption } from "./weekly/menu";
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
    if (known.has(value) && !picked.includes(value)) picked.push(value);
  }
  return picked.slice(0, MAX_RECIPES_PER_MENU);
}

export interface OwnPick {
  /** Het mandje voor precies de gekozen recepten. */
  pick: MenuOption;
  /** De voordeligste mix met hetzelfde aantal recepten (hoogstens twee keukens). */
  cheapest: MenuOption;
  /** Wat de eigen keuze meer kost dan de voordeligste mix, in euro; nooit negatief. */
  extra: number;
}

/** Wat de eigen keuze meer kost dan de voordeligste mix; een goedkopere keuze geeft nul, geen negatief bedrag. */
export function extraCost(pickCost: number, cheapestCost: number): number {
  return Math.max(0, round2(pickCost - cheapestCost));
}

/**
 * Prijst de gekozen recepten en zet ze naast de voordeligste mix met evenveel recepten, zodat de bezoeker ziet wat
 * de vrije keuze kost. De voordeligste mix is begrensd tot twee keukens, een eigen keuze kan er meer combineren;
 * is die toevallig goedkoper dan rekenen we geen meerprijs.
 */
export function priceOwnPick(recipeIds: string[], today: string = todayInAmsterdam()): OwnPick | null {
  if (recipeIds.length < MIN_RECIPES_PER_MENU || recipeIds.length > MAX_RECIPES_PER_MENU) return null;
  const cheapest = getDemoMenu([], today, recipeIds.length)?.options[0];
  if (!cheapest) return null;
  const pick = recomputeOption(demoContext(today), [], recipeIds, []);
  return { pick, cheapest, extra: extraCost(pick.cost, cheapest.cost) };
}

/** Wat een bezoeker erover moet weten; een indicatie, geen bewaaradvies: de verpakking is leidend. */
export const SHELF_NOTE: Record<Houdbaarheid, string> = {
  vers: "snel opmaken, bewaar gekoeld",
  koelkast: "houdt een paar weken",
  droog: "lang houdbaar in de kast",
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

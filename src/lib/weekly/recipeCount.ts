import { DEFAULT_RECIPES_PER_MENU, MAX_RECIPES_PER_MENU, MIN_RECIPES_PER_MENU } from "../algorithm/select";
import type { CustomerState } from "./types";

/** Aantal recepten in het wekelijkse menu voor een klant die er niets over zei. */
export const DEFAULT_RECIPE_COUNT = DEFAULT_RECIPES_PER_MENU;

/** Geheel getal binnen de grenzen van de rekenkern (2 tot 6). */
export function isValidRecipeCount(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= MIN_RECIPES_PER_MENU && value <= MAX_RECIPES_PER_MENU;
}

/** Controleert een ingevoerd aantal recepten (2 tot 6, geheel) en geeft het terug. */
export function parseRecipeCount(value: number): number {
  if (!isValidRecipeCount(value)) {
    throw new Error(`aantal recepten moet een geheel getal zijn van ${MIN_RECIPES_PER_MENU} tot ${MAX_RECIPES_PER_MENU}`);
  }
  return value;
}

/** Het aantal recepten van deze klant; zonder veld of met een ongeldige opgeslagen waarde geldt de standaard. */
export function recipeCountOf(state: Pick<CustomerState, "aantalRecepten">): number {
  const value = state.aantalRecepten;
  return isValidRecipeCount(value) ? value : DEFAULT_RECIPE_COUNT;
}

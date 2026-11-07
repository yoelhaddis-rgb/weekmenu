import type { Recipe } from "./algorithm/types";

/** De recepten in de data zijn geschreven voor 2 personen; dat is ook de standaard. */
export const DEFAULT_PERSONS = 2;
export const MIN_PERSONS = 1;
export const MAX_PERSONS = 6;

/** Het aantal personen uit de querystring: een geheel getal van 1 tot 6, anders 2. De waarde komt van een bezoeker. */
export function parsePersons(raw: string | string[] | undefined): number {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (value === undefined || !/^\d$/.test(value)) return DEFAULT_PERSONS;
  const persons = Number(value);
  return persons >= MIN_PERSONS && persons <= MAX_PERSONS ? persons : DEFAULT_PERSONS;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Het recept voor een ander aantal personen: de hoeveelheden schalen lineair mee (2 personen is de basis) en we rekenen af
 * op twee decimalen. De stappen en de tijd blijven zoals ze zijn; die zijn voor 2 personen geschreven.
 */
export function scaleRecipe(recipe: Recipe, persons: number): Recipe {
  if (persons === DEFAULT_PERSONS) return recipe;
  const factor = persons / DEFAULT_PERSONS;
  return {
    ...recipe,
    ingredienten: recipe.ingredienten.map((line) => ({ ...line, hoeveelheid: round2(line.hoeveelheid * factor) })),
  };
}

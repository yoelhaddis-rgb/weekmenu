import type { Combo } from "./select";

export type ReviewItem =
  | { type: "substitutie"; ingredientId: string }
  | { type: "voorraad"; ingredientId: string; elapsedFraction: number };

/** Een pantry-aanname komt in de review zodra minstens dit deel van de cooldown is verstreken. */
export const PANTRY_REVIEW_THRESHOLD = 0.5;

export function buildReview(combo: Combo): ReviewItem[] {
  const substitutions: ReviewItem[] = combo.basket.lines
    .filter((line) => line.substituted)
    .map((line) => ({ type: "substitutie", ingredientId: line.ingredientId }));

  const stockAssumptions: ReviewItem[] = combo.coverage
    .filter((c) => c.elapsedFraction >= PANTRY_REVIEW_THRESHOLD)
    .map((c) => ({
      type: "voorraad",
      ingredientId: c.ingredientId,
      elapsedFraction: c.elapsedFraction,
    }));

  return [...substitutions, ...stockAssumptions];
}

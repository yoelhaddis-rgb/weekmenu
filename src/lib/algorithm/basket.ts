import { planPackages } from "./packages";
import type {
  Basket,
  BasketLine,
  CandidateProduct,
  Catalog,
  Ingredient,
  Recipe,
} from "./types";

const toCents = (euro: number) => Math.round(euro * 100);

/** Een ingrediënt heeft geen enkel leverbaar kandidaatproduct; de aanroeper kan die combinatie overslaan. */
export class NoProductsError extends Error {
  constructor(readonly ingredientId: string) {
    super(`geen kandidaatproducten beschikbaar voor ingrediënt "${ingredientId}"`);
    this.name = "NoProductsError";
  }
}

export function aggregateNeeds(recipes: Recipe[]): Record<string, number> {
  const needs: Record<string, number> = {};
  for (const recipe of recipes) {
    for (const line of recipe.ingredienten) {
      needs[line.id] = (needs[line.id] ?? 0) + line.hoeveelheid;
    }
  }
  return needs;
}

/** Staples mogen uit alle leverbare producten kiezen; bepalende ingrediënten alleen uit primaire, met terugval. */
function selectCandidates(
  ingredient: Ingredient,
  products: CandidateProduct[],
): { candidates: CandidateProduct[]; substituted: boolean } {
  const available = products.filter((p) => p.available !== false);
  if (ingredient.type === "staple") {
    return { candidates: available, substituted: false };
  }
  const primary = available.filter((p) => p.primary !== false);
  if (primary.length > 0) return { candidates: primary, substituted: false };
  return { candidates: available, substituted: available.length > 0 };
}

export function planBasket(
  needs: Record<string, number>,
  catalog: Catalog,
): Basket {
  const lines: BasketLine[] = [];
  let costCents = 0;
  let wasteCents = 0;

  for (const [ingredientId, need] of Object.entries(needs)) {
    const ingredient = catalog.ingredients[ingredientId];
    if (!ingredient) throw new Error(`onbekend ingrediënt "${ingredientId}"`);

    const { candidates, substituted } = selectCandidates(
      ingredient,
      catalog.products[ingredientId] ?? [],
    );
    if (candidates.length === 0) throw new NoProductsError(ingredientId);

    const plan = planPackages(need, candidates);
    lines.push({ ingredientId, need, plan, substituted });
    costCents += toCents(plan.cost);

    if (ingredient.houdbaarheid === "vers" && plan.waste > 0) {
      wasteCents += (plan.waste * toCents(plan.cost)) / (need + plan.waste);
    }
  }

  const cost = costCents / 100;
  const verseWasteValue = Math.round(wasteCents) / 100;
  return {
    lines,
    cost,
    verseWasteValue,
    score: Math.round(costCents + Math.round(wasteCents)) / 100,
  };
}

import type { Ingredient, Recipe } from "./algorithm/types";
export type Diet = "alles" | "vegetarisch" | "pescotarisch";
export function parseDiet(raw: string | string[] | undefined): Diet {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return value === "vegetarisch" || value === "pescotarisch" ? value : "alles";
}
/** Afgeleid uit generieke ingrediënten; etiketten blijven leidend. Onbekende categorie valt af. */
export function allowsRecipe(recipe: Recipe, ingredients: Record<string, Ingredient>, diet: Diet, avoid: readonly string[] = []): boolean {
  if (recipe.ingredienten.some(({id}) => avoid.includes(id))) return false;
  if (diet === "alles") return true;
  return recipe.ingredienten.every(({id}) => {
    const category = Object.hasOwn(ingredients, id) ? ingredients[id].categorie : undefined;
    return category === "overig" || (diet === "pescotarisch" && category === "vis");
  });
}

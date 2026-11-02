import ingredientsFile from "../../data/ingredienten.json";
import productsFile from "../../data/producten.json";
import referenceFile from "../../data/referentie.json";
import recipesFile from "../../data/recepten.json";
import type { Catalog, CandidateProduct, Ingredient, Recipe } from "./algorithm/types";
import { withValidBonuses } from "./snapshot";
import type { Reference } from "./weekly/types";

interface ProductRecord {
  id: string;
  naam: string;
  size: number;
  price: number;
  bonusPrice?: number;
  bonusGeldigVanaf?: string;
  bonusGeldigTot?: string;
  primary?: boolean;
}

export function loadIngredients(): Record<string, Ingredient> {
  return ingredientsFile.ingredienten as Record<string, Ingredient>;
}

export function loadRecipes(): Recipe[] {
  return recipesFile.recepten as Recipe[];
}

/** Datum en bron van de prijssnapshot in data/producten.json. */
export function snapshotInfo(): { datum: string; bron: string } {
  return { datum: productsFile._meta.datum, bron: productsFile._meta.bron };
}

/**
 * Ingrediënten plus de kandidaat-AH-producten uit de laatste prijssnapshot.
 * Bonusprijzen die op `today` verlopen zijn (of zonder einddatum) vallen weg.
 */
export function loadCatalog(today: string = new Date().toISOString().slice(0, 10)): Catalog {
  const products: Record<string, CandidateProduct[]> = {};
  for (const [ingredientId, list] of Object.entries(
    productsFile.producten as Record<string, ProductRecord[]>,
  )) {
    products[ingredientId] = withValidBonuses(
      list.map((p) => ({
        id: p.id,
        name: p.naam,
        size: p.size,
        price: p.price,
        ...(p.bonusPrice !== undefined && { bonusPrice: p.bonusPrice }),
        ...(p.bonusGeldigVanaf !== undefined && { bonusValidFrom: p.bonusGeldigVanaf }),
        ...(p.bonusGeldigTot !== undefined && { bonusValidUntil: p.bonusGeldigTot }),
        ...(p.primary !== undefined && { primary: p.primary }),
      })),
      today,
    );
  }
  return { ingredients: loadIngredients(), products };
}

/** De HelloFresh-referentieprijs voor de besparingsberekening. */
export function loadReference(): Reference {
  return referenceFile as Reference;
}

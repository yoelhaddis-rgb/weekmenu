export type Houdbaarheid = "vers" | "koelkast" | "droog";
export type IngredientType = "staple" | "bepalend";

export interface Ingredient {
  /** Generieke receptcategorie, geen gecontroleerde allergeneninformatie. */
  categorie?: "vlees" | "vis" | "overig";
  naam: string;
  type: IngredientType;
  houdbaarheid: Houdbaarheid;
  eenheid: string;
}

export interface RecipeLine {
  id: string;
  hoeveelheid: number;
}

export interface Recipe {
  id: string;
  naam: string;
  keuken: string;
  vegetarisch: boolean;
  ingredienten: RecipeLine[];
  /** Korte uitleg voor op de receptpagina (hoogstens 160 tekens). */
  beschrijving?: string;
  /** Totale bereidingstijd in minuten. */
  tijd?: number;
  /** Bereidingsstappen, 4 tot 6. */
  stappen?: string[];
}

/** Een concreet AH-product dat een generiek ingrediënt kan vervullen. */
export interface CandidateProduct {
  id: string;
  /** Leesbare naam voor in de afvinklijst en de review. */
  name?: string;
  size: number;
  price: number;
  bonusPrice?: number;
  /** Eerste dag (ISO) waarop bonusPrice geldt; zonder begindatum telt de bonus niet. */
  bonusValidFrom?: string;
  /** Laatste dag (ISO) waarop bonusPrice geldt; zonder einddatum telt de bonus niet. */
  bonusValidUntil?: string;
  /** ISO-datum waarop dit product voor het laatst op ah.nl is uitgelezen (prijsdatum per product). */
  seen?: string;
  /** false = alleen als terugval gebruiken (substitutie, vraagt review). Standaard true. */
  primary?: boolean;
  /** false = momenteel niet leverbaar. Standaard true. */
  available?: boolean;
}

export interface PackageChoice {
  productId: string;
  count: number;
  size: number;
  unitPrice: number;
}

export interface PackagePlan {
  packs: PackageChoice[];
  /** Totale kosten in euro, afgerond op centen. */
  cost: number;
  /** Onbenutte hoeveelheid in de eenheid van het ingrediënt. */
  waste: number;
}

/** Alles wat het algoritme weet over ingrediënten en de AH-producten die ze kunnen vervullen. */
export interface Catalog {
  ingredients: Record<string, Ingredient>;
  /** Kandidaatproducten per ingrediënt-id. */
  products: Record<string, CandidateProduct[]>;
}

export interface BasketLine {
  ingredientId: string;
  need: number;
  plan: PackagePlan;
  /** true = er is een terugvalproduct gekozen omdat het primaire product ontbreekt. */
  substituted: boolean;
}

export interface Basket {
  lines: BasketLine[];
  cost: number;
  /** Waarde van onbenutte verse ingrediënten in euro. */
  verseWasteValue: number;
  /** cost + verseWasteValue; lager is beter. */
  score: number;
}

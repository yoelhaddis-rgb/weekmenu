/**
 * Recepten waarvoor een afbeelding in public/recepten/ staat. Het zijn AI-gegenereerde afbeeldingen:
 * toon ze altijd met het label "AI-afbeelding". De test in recipe-images.test.ts bewaakt dat deze lijst en de map gelijk zijn.
 */
export const RECIPE_IMAGE_IDS: readonly string[] = [
  "az-bami-goreng-kip",
  "az-kip-teriyaki",
  "az-nasi-goreng",
  "az-roerbak-noedels",
  "az-thaise-rode-curry",
  "gr-gevulde-paprikas",
  "gr-griekse-salade-pita",
  "gr-keftedes-rijst",
  "gr-kip-gyros",
  "gr-ovenschotel-aubergine-feta",
  "in-kikkererwtencurry",
  "in-kip-tikka-masala",
  "in-linzendal-spinazie",
  "it-kip-tomaat-mozzarella",
  "it-pasta-alla-norma",
  "it-spaghetti-arrabbiata",
  "it-tomaat-mozzarella-pasta",
  "it-tomatenrisotto",
  "mx-burrito-bowl",
  "mx-chili-sin-carne",
  "mx-kip-fajitas",
  "mx-quesadillas",
  "mx-tacos-gehakt",
  "nl-boerenkoolstamppot",
  "nl-hutspot-gehaktbal",
  "nl-kip-champignonroomsaus",
  "nl-spinaziestamppot-ei",
  "nl-zalm-puree-broccoli",
];

const KNOWN = new Set(RECIPE_IMAGE_IDS);

/** Het adres van de afbeelding bij een recept, of null als er (nog) geen is. */
export function recipeImageUrl(recipeId: string): string | null {
  return KNOWN.has(recipeId) ? `/recepten/${recipeId}.webp` : null;
}

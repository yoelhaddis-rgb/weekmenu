/**
 * Recepten waarvoor een afbeelding in public/recepten/ staat. Het zijn AI-gegenereerde afbeeldingen:
 * toon ze altijd met het label "AI-afbeelding". De test in recipe-images.test.ts bewaakt dat deze lijst en de map gelijk zijn.
 */
export const RECIPE_IMAGE_IDS: readonly string[] = [
  "az-bami-goreng-kip",
  "az-gehakt-roerbak",
  "az-kip-teriyaki",
  "az-kokos-groentecurry",
  "az-nasi-goreng",
  "az-roerbak-noedels",
  "az-thaise-rode-curry",
  "az-zalm-teriyaki",
  "gr-gevulde-paprikas",
  "gr-griekse-salade-pita",
  "gr-keftedes-rijst",
  "gr-kip-feta-oven",
  "gr-kip-gyros",
  "gr-ovenschotel-aubergine-feta",
  "gr-spinazie-feta-pita",
  "gr-zalm-citroen-rijst",
  "in-aloo-gobi-naan",
  "in-bloemkool-linzencurry",
  "in-butter-chicken-naan",
  "in-gehakt-keema",
  "in-kikkererwtencurry",
  "in-kip-spinazie-curry",
  "in-kip-tikka-masala",
  "in-linzendal-spinazie",
  "it-kip-tomaat-mozzarella",
  "it-pasta-alla-norma",
  "it-pasta-champignon-room",
  "it-risotto-champignon",
  "it-spaghetti-arrabbiata",
  "it-tomaat-mozzarella-pasta",
  "it-tomatenrisotto",
  "it-zalm-pasta-citroen",
  "mx-burrito-bowl",
  "mx-chili-sin-carne",
  "mx-gevulde-paprika-bonen",
  "mx-guacamole-wraps",
  "mx-kip-enchiladas",
  "mx-kip-fajitas",
  "mx-quesadillas",
  "mx-tacos-gehakt",
  "nl-bloemkool-kaassaus",
  "nl-boerenkoolstamppot",
  "nl-champignon-kaas-oven",
  "nl-hutspot-gehaktbal",
  "nl-kip-champignonroomsaus",
  "nl-sperziebonen-gehakt",
  "nl-spinaziestamppot-ei",
  "nl-zalm-puree-broccoli",
  "tr-gevulde-aubergine-gehakt",
  "tr-gevulde-paprika-bulgur",
  "tr-kikkererwten-pilav",
  "tr-kip-kebab-bulgur",
  "tr-kofte-bulgur",
  "tr-linzensoep-pita",
  "tr-menemen-pita",
  "tr-zalm-bulgur",
];

const KNOWN = new Set(RECIPE_IMAGE_IDS);

/** Het adres van de afbeelding bij een recept, of null als er (nog) geen is. */
export function recipeImageUrl(recipeId: string): string | null {
  return KNOWN.has(recipeId) ? `/recepten/${recipeId}.webp` : null;
}

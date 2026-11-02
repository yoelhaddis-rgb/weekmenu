/**
 * Stopcriterium voor de receptafbeeldingen: klaar als elk recept een foto heeft.
 *   npx tsx scripts/missing-images.ts      (exitcode 1 zolang er foto's ontbreken)
 */
import { loadRecipes } from "../src/lib/data";
import { RECIPE_IMAGE_IDS } from "../src/lib/recipe-images";

const recipes = loadRecipes();
const have = new Set<string>(RECIPE_IMAGE_IDS);
const missing = recipes.filter((r) => !have.has(r.id));
console.log(`Foto's: ${recipes.length - missing.length} van ${recipes.length}`);
for (const r of missing) console.log(`  ontbreekt: ${r.id}`);
process.exit(missing.length === 0 ? 0 : 1);

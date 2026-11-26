/**
 * Document-uitbreiding (FBB-74): een model schrijft per recept woorden en vragen waarmee iemand dat gerecht zou zoeken.
 * Eenmalig, lokaal, via de bestaande Claude-login. Het model ziet alleen het recept, nooit een testvraag.
 *   npm run advies:uitbreiden   schrijft data/zoekwoorden.json (slaat bestaande recepten over)
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { cliEnv, modelVerboden } from "../src/lib/advies/model";
import { loadIngredients, loadRecipes } from "../src/lib/data";

const UIT = "data/zoekwoorden.json";
const MODEL = "claude-sonnet-5-5";
const SYSTEEM = `Je krijgt één recept als JSON. Bedenk hoe gewone Nederlanders dit gerecht zouden zoeken als ze de naam niet kennen: sfeer, gelegenheid, seizoen, smaak, textuur, manier van eten, soort gerecht, gemak. Schrijf 20 korte, gevarieerde zoekzinnen in gewone taal, met verschillende woorden en synoniemen. Alleen wat echt op dit gerecht past. Geen gezondheid, dieet, allergie, voedingswaarde of prijs, en geen ontkenningen. Antwoord met alleen JSON: {"zinnen":["..."]}`;
const SYSTEEM_WOORDEN = `Je krijgt één recept als JSON. Schrijf 50 losse Nederlandse woorden of woordparen die gewone mensen zouden gebruiken om dit soort gerecht te omschrijven zonder de naam te kennen: gevoel, gelegenheid, seizoen, dagdeel, gezelschap, smaak, textuur, kleur, geur, bereiding, keukengerei, manier van eten, bijgerecht, spreektaal en synoniemen. Alleen wat echt past. Geen gezondheid, dieet, allergie, voedingswaarde of prijs, en geen ontkenningen. Antwoord met alleen JSON: {"zinnen":["..."]}`;
const SYSTEEM_SPREEKTAAL = `Je krijgt één recept als JSON. Schrijf 25 verschillende zinnen in gewone spreektaal die iemand tegen een vriend zou zeggen als die zin heeft in dit soort gerecht maar de naam niet kent: over de dag, het weer, gezelschap, herinneringen, haast, gemak, opruimen, hoe je het eet. Varieer zinsbouw en woorden. Alleen positieve wensen die echt op dit gerecht passen: geen ontkenning, afkeer, gezondheid, dieet, allergie, voedingswaarde of prijs. Antwoord met alleen JSON: {"zinnen":["..."]}`;
const ronde3 = process.argv.includes("--spreektaal");
const ronde2 = process.argv.includes("--woorden");
if (modelVerboden(process.env)) { console.error("Niet in productie of op Vercel."); process.exit(1); }
const I = loadIngredients();
const uit: { _meta: object; recepten: Record<string, string[]>; woorden?: Record<string, string[]>; spreektaal?: Record<string, string[]> } = existsSync(UIT) ? JSON.parse(readFileSync(UIT, "utf8")) : { _meta: {}, recepten: {} };
uit._meta = { toelichting: "Door een AI-model geschreven zoekzinnen per recept (document-uitbreiding). Alleen voor zoeken, nooit als feit tonen.", model: MODEL };
const doel = ronde3 ? (uit.spreektaal ??= {}) : ronde2 ? (uit.woorden ??= {}) : uit.recepten;
for (const r of loadRecipes()) {
  if (doel[r.id]) continue;
  const invoer = JSON.stringify({ naam: r.naam, keuken: r.keuken, tijd: r.tijd, ingredienten: r.ingredienten.map((l) => I[l.id].naam), beschrijving: r.beschrijving, stappen: r.stappen });
  try {
    const d = JSON.parse(execFileSync("claude", ["-p", "--model", MODEL, "--output-format", "json", "--tools", "", "--strict-mcp-config", "--setting-sources", "", "--no-session-persistence", "--disable-slash-commands", "--effort", "low", "--system-prompt", ronde3 ? SYSTEEM_SPREEKTAAL : ronde2 ? SYSTEEM_WOORDEN : SYSTEEM], { input: invoer, cwd: tmpdir(), env: cliEnv(process.env) as NodeJS.ProcessEnv, timeout: 120_000, killSignal: "SIGKILL", encoding: "utf8" }));
    if (d.is_error !== false) throw new Error("model gaf een fout");
    const z = JSON.parse(String(d.result).trim().replace(/^```(?:json)?\s*|\s*```$/g, "")).zinnen;
    if (!Array.isArray(z) || z.length < 10 || !z.every((x) => typeof x === "string" && x.length < 160)) throw new Error("vorm");
    doel[r.id] = z;
    writeFileSync(UIT, JSON.stringify(uit, null, 1));
    console.log(r.id, z.length);
  } catch (e) { console.error("MISLUKT", r.id, (e as Error).message.slice(0, 80)); }
}
console.log(`${Object.keys(doel).length} van ${loadRecipes().length}`);

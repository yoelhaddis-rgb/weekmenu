/**
 * Matcht de gekopieerde tekst van ah.nl/bonus op data/producten.json.
 *
 *   npm run bonus -- <bestand>                      toon de controletabel (schrijft niets)
 *   npm run bonus -- <bestand> --apply --accept 1,2 schrijf alleen deze product-id's (zeker = aanbevolen, of twijfel)
 *                                                   als bonusPrice/bonusGeldigVanaf/bonusGeldigTot; zonder --accept niets
 *
 * Het bestand bevat de innerText van ah.nl/bonus, als gewone tekst of als één JSON-string.
 * Bonussen zijn alleen voor één stuk (geen "2 voor", "1+1"); zie README, "Bonus van de week".
 */
import { readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { parseBonusText } from "../src/lib/bonus";
import { planBonusImport, type BonusMatch } from "../src/lib/bonus-match";
import { todayInAmsterdam } from "../src/lib/context";

const PRODUCTS_FILE = new URL("../data/producten.json", import.meta.url);

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { apply: { type: "boolean" }, accept: { type: "string" } },
});
const [file] = positionals;
if (!file) {
  console.error("Gebruik: npm run bonus -- <bestand> [--apply] [--accept id,id]");
  process.exit(1);
}

let text = readFileSync(file, "utf8");
if (text.trimStart().startsWith('"')) text = JSON.parse(text) as string;

const today = todayInAmsterdam();
const { week, weekFout, acties } = parseBonusText(text, today);
// Zonder één geldige weekkop (maandag t/m zondag) tonen we de tabel wel, maar is niets schrijfbaar.
if (!week) console.log(`Let op: geen geldige bonusweek: ${weekFout}. Niets is schrijfbaar; --apply en --accept weigeren.`);

const fileText = readFileSync(PRODUCTS_FILE, "utf8");
const accepted = new Set((values.accept ?? "").split(",").map((s) => s.trim()).filter(Boolean));
let plan: ReturnType<typeof planBonusImport>;
try {
  plan = planBonusImport(fileText, week, acties, today, accepted, weekFout);
} catch (e) {
  console.error((e as Error).message);
  process.exit(1);
}
const { matches, producten } = plan;

const soorten = new Map<string, number>();
for (const a of acties) soorten.set(a.soort, (soorten.get(a.soort) ?? 0) + 1);
const weekTekst = week ? `${week.vanaf} t/m ${week.tot}` : "onbekend";
console.log(`Week ${weekTekst}; ${acties.length} acties (${[...soorten].map(([s, n]) => `${s} ${n}`).join(", ")}).`);
console.log(`Onze producten: ${producten}; met een match: ${matches.length}; zonder: ${producten - matches.length}.`);

const row = (m: BonusMatch) => {
  const price = m.bonusPrice !== undefined ? `${m.product.price.toFixed(2)} -> ${m.bonusPrice.toFixed(2)}` : `${m.product.price.toFixed(2)} -> (geen)`;
  return `  ${m.product.id.padStart(7)} ${m.product.naam} [${m.product.ingredient}]\n          ${price}  geldig ${weekTekst}\n          actie: "${m.actie.actietekst}" op "${m.actie.naam}"${m.actie.inhoud ? ` (${m.actie.inhoud})` : ""}\n          ${m.reden}`;
};
for (const [status, title] of [["zeker", "ZEKER (aanbevolen, alleen met --accept)"], ["twijfel", "TWIJFEL (alleen met --accept)"], ["genegeerd", "GENEGEERD (regel)"]] as const) {
  const list = matches.filter((m) => m.status === status);
  console.log(`\n${title}: ${list.length}`);
  for (const m of list) console.log(row(m));
}

if (week && week.tot < today) console.log(`\nLet op: deze week is al voorbij (${week.tot}, vandaag ${today}).`);

if (!values.apply) {
  console.log("\nDry-run: niets geschreven. Controleer de tabel en schrijf met --apply --accept <id>,<id>; zonder --accept wordt niets geschreven.");
  process.exit(0);
}
if (!week) {
  console.error(`Niet geschreven: geen geldige bonusweek (${weekFout}).`);
  process.exit(1);
}
if (week.tot < today) {
  console.error("Niet geschreven: de bonusweek is al voorbij.");
  process.exit(1);
}

for (const p of plan.pending) console.log(`pending: ${p.id} blijft ongemoeid, de lopende bonus loopt t/m ${p.tot}; pas de nieuwe week toe na ${p.tot}.`);
writeFileSync(PRODUCTS_FILE, plan.text);
console.log(`\nGeschreven: ${plan.geschreven.length} bonussen (${plan.geschreven.filter((m) => m.status === "zeker").length} aanbevolen, ${plan.geschreven.filter((m) => m.status === "twijfel").length} twijfel; alleen via --accept); ${plan.pending.length} in wacht (pending); verlopen bonusvelden verwijderd bij ${plan.verwijderd.length} producten.`);

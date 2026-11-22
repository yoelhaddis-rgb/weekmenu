/**
 * Volgorde voor de handmatige AH-prijscontrole op basis van het Checkjebon-signaal (FBB-113).
 *
 *   npm run checkjebon -- <supermarkets.json> [--top 30]
 *
 * <supermarkets.json> is de gepubliceerde export van github.com/supermarkt/checkjebon (data/supermarkets.json),
 * zelf gedownload als bestand. Dit script scrapet niets, opent geen AH-pagina en SCHRIJFT NIETS: Checkjebon-prijzen
 * worden nooit een gebruikersprijs, `gezien`-datum of bonus. Prijzen veranderen alleen via `npm run pricecheck`.
 */
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { buildCheckOrder, catalogFromProducten, matchCheckjebon, type CheckjebonRecord } from "../src/lib/checkjebon";

const { positionals, values } = parseArgs({ allowPositionals: true, options: { top: { type: "string" } } });
const file = positionals[0];
if (!file) {
  console.error("Gebruik: npm run checkjebon -- <supermarkets.json> [--top 30]");
  process.exit(1);
}

const topText = values.top ?? "30";
const top = Number(topText);
if (!/^[1-9]\d{0,5}$/.test(topText)) {
  console.error(`Ongeldige --top "${values.top}": geef een heel getal van 1 of meer.`);
  process.exit(1);
}

const stores = JSON.parse(readFileSync(file, "utf8")) as Array<{ n: string; d: CheckjebonRecord[] }>;
const ah = Array.isArray(stores) ? stores.find((s) => s.n === "ah") : undefined;
if (!ah || !Array.isArray(ah.d)) {
  console.error('Geen winkel "ah" met producten in dit bestand: is dit de Checkjebon-export?');
  process.exit(1);
}

const ingredientData = JSON.parse(readFileSync("data/ingredienten.json", "utf8"));
const catalog = catalogFromProducten(
  JSON.parse(readFileSync("data/producten.json", "utf8")),
  ingredientData.ingredienten ?? ingredientData,
);
const matches = matchCheckjebon(catalog, ah.d);
const order = buildCheckOrder(matches);
const count = (status: string) => matches.filter((m) => m.status === status).length;
const exact = matches.filter((m) => m.status === "exact");
const afwijkend = order.filter((r) => r.reden === "prijsafwijking");
const gem = exact.length > 0 ? exact.reduce((s, m) => s + (m.afwijking ?? 0), 0) / exact.length : 0;

console.log(`Checkjebon-signaal (alleen volgorde, niets geschreven). AH-records: ${ah.d.length}; onze producten: ${catalog.length}.`);
console.log(
  `Exact gekoppeld: ${exact.length} (waarvan ${afwijkend.length} met prijsafwijking, gemiddeld ${(gem * 100).toFixed(1)}%); ` +
    `verpakking onzeker: ${count("verpakking-onzeker")}; ontbreekt: ${count("ontbreekt")}; dubbel: ${count("dubbel")}.`,
);
console.log("Let op: de export heeft geen controledatum per product. Een afwijking is een reden om te kijken, geen nieuwe prijs.\n");

console.log(`Controleer eerst (top ${top} van ${order.length}):`);
for (const r of order.slice(0, top)) {
  const signaal = r.signaalPrijs !== undefined ? ` signaal €${r.signaalPrijs.toFixed(2)} (${r.signaalVerpakking})` : "";
  const pct = r.afwijking !== undefined ? ` ${(r.afwijking * 100).toFixed(0)}%` : "";
  console.log(`  ${r.id.padStart(7)}  ${r.reden.padEnd(24)} ons €${r.onzePrijs.toFixed(2)}${signaal}${pct}  gezien ${r.gezien ?? "?"}  ${r.naam}`);
}

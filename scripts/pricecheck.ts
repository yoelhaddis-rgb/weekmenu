/**
 * Vergelijkt de ruwe tekst van AH-productpagina's met data/producten.json.
 *
 *   npm run pricecheck -- <ah-raw.jsonl>            toon wat afwijkt
 *   npm run pricecheck -- <ah-raw.jsonl> --apply    neem gewone prijswijzigingen over en zet `gezien` op vandaag
 *                                                   voor elk product dat in de invoer stond en klopt (ook als de prijs
 *                                                   gelijk bleef); producten die niet in de invoer stonden houden hun datum
 *   npm run pricecheck -- --stats                   leeftijd per product en het gewogen aandeel verse hoofdproducten
 *
 * De invoer heeft per regel {"id": "4088", "raw": "Terug Alles van AH 1 . 79 500 g AH Tomaten ..."}.
 * Het uitlezen zelf gebeurt via de browser; zie "Wekelijks de AH-prijzen verversen" in de README.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { todayInAmsterdam } from "../src/lib/context";
import { loadRecipes } from "../src/lib/data";
import {
  applyCheck,
  compareToSnapshot,
  parseAhRaw,
  priceStats,
  type CheckResult,
} from "../src/lib/pricecheck";

const PRODUCTS_FILE = new URL("../data/producten.json", import.meta.url);

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { apply: { type: "boolean" }, stats: { type: "boolean" } },
});
const [rawFile] = positionals;
if (!rawFile && !values.stats) {
  console.error("Gebruik: npm run pricecheck -- <ah-raw.jsonl> [--apply]   of   npm run pricecheck -- --stats");
  process.exit(1);
}

const fileText = readFileSync(PRODUCTS_FILE, "utf8");
const snapshot = JSON.parse(fileText) as {
  producten: Record<string, { id: string; naam: string; price: number; gezien?: string }[]>;
};
const products = Object.entries(snapshot.producten).flatMap(([ingredient, list]) => list.map((p) => ({ ...p, ingredient })));

if (!rawFile) {
  const today = todayInAmsterdam();
  const stats = priceStats(products, loadRecipes(), today);
  for (const row of stats.rows) console.log(`${String(row.ageDays).padStart(4)} d  ${row.gezien}  ${row.id} (${row.ingredient}, "${row.naam}")`);
  const pct = Math.round(stats.weightedFreshShare * 100);
  console.log(
    `\nVandaag ${today}: ${stats.mainFresh} van ${stats.mainProducts} hoofdproducten jonger dan 7 dagen; ` +
      `gewogen naar gebruik in de recepten is ${pct}% vers.`,
  );
  process.exit(0);
}

const raws = new Map<string, string>();
for (const line of readFileSync(rawFile, "utf8").split("\n").filter(Boolean)) {
  const { id, raw } = JSON.parse(line) as { id: string; raw: string };
  raws.set(id, raw);
}

const results: CheckResult[] = [];
const missing: string[] = [];
for (const product of products) {
  if (!raws.has(product.id)) {
    missing.push(product.id);
    continue;
  }
  results.push(compareToSnapshot(product, parseAhRaw(raws.get(product.id)!)));
}

const byId = new Map(products.map((p) => [p.id, p]));
const label = (r: CheckResult) => `${r.id} (${byId.get(r.id)?.ingredient}, "${byId.get(r.id)?.naam}")`;
const show = (status: CheckResult["status"], title: string, detail: (r: CheckResult) => string) => {
  const list = results.filter((r) => r.status === status);
  if (list.length === 0) return;
  console.log(`\n${title} (${list.length})`);
  for (const r of list) console.log(`  ${label(r)}: ${detail(r)}`);
};

console.log(`Gelezen: ${results.length} van ${products.length} producten; ontbrekend: ${missing.length}`);
console.log(`ok: ${results.filter((r) => r.status === "ok").length}`);
show("prijs", "Prijs gewijzigd (veilig over te nemen)", (r) => `${r.oud} -> ${r.nieuw}`);
show("controle", "Grote prijssprong, controleer zelf", (r) => `${r.oud} -> ${r.nieuw}`);
show("naam", "Andere productnaam op ah.nl", (r) => `nu "${r.nieuweNaam}", prijs ${r.oud} -> ${r.nieuw}`);
show("actie", "Actie gevonden (we nemen geen bonussen over)", (r) => `${r.actie}; getoonde prijs ${r.nieuw}, snapshot ${r.oud}`);
show("leeg", "Pagina onleesbaar", () => "geen prijs gevonden");
if (missing.length > 0) console.log(`\nNiet uitgelezen: ${missing.join(", ")}`);

if (values.apply) {
  const today = todayInAmsterdam();
  const { text, prices, seen } = applyCheck(fileText, results, today);
  writeFileSync(PRODUCTS_FILE, text);
  console.log(
    `\nToegepast: ${Object.keys(prices).length} prijzen overgenomen; gezien gezet op ${today} voor ${seen.length} van ${products.length} producten ` +
      `(niet voor ${results.length - seen.length} uitgelezen producten die een mens moet bekijken, en niet voor ${missing.length} die niet in de invoer stonden).`,
  );
}

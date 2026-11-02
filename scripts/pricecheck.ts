/**
 * Vergelijkt de ruwe tekst van AH-productpagina's met data/producten.json.
 *
 *   npm run pricecheck -- <ah-raw.jsonl>            toon wat afwijkt
 *   npm run pricecheck -- <ah-raw.jsonl> --apply    neem gewone prijswijzigingen over (en zet de datum op vandaag
 *                                                   als alle producten zijn gelezen en niets op een mens wacht)
 *
 * De invoer heeft per regel {"id": "4088", "raw": "Terug Alles van AH 1 . 79 500 g AH Tomaten ..."}.
 * Het uitlezen zelf gebeurt via de browser; zie "Wekelijks de AH-prijzen verversen" in de README.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { todayInAmsterdam } from "../src/lib/context";
import {
  applyPriceUpdates,
  canBumpDate,
  compareToSnapshot,
  parseAhRaw,
  setSnapshotDate,
  updatablePrice,
  type CheckResult,
} from "../src/lib/pricecheck";

const PRODUCTS_FILE = new URL("../data/producten.json", import.meta.url);

const { values, positionals } = parseArgs({ allowPositionals: true, options: { apply: { type: "boolean" } } });
const [rawFile] = positionals;
if (!rawFile) {
  console.error("Gebruik: npm run pricecheck -- <ah-raw.jsonl> [--apply]");
  process.exit(1);
}

const fileText = readFileSync(PRODUCTS_FILE, "utf8");
const snapshot = JSON.parse(fileText) as { producten: Record<string, { id: string; naam: string; price: number }[]> };
const products = Object.entries(snapshot.producten).flatMap(([ingredient, list]) => list.map((p) => ({ ...p, ingredient })));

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
  const updates = Object.fromEntries(
    results.flatMap((r) => {
      const price = updatablePrice(r);
      return price === null ? [] : [[r.id, price] as const];
    }),
  );
  let text = applyPriceUpdates(fileText, updates);
  const bump = canBumpDate(results, products.length);
  if (bump) text = setSnapshotDate(text, todayInAmsterdam());
  writeFileSync(PRODUCTS_FILE, text);
  console.log(
    `\nToegepast: ${Object.keys(updates).length} prijzen. ` +
      (bump ? `Snapshotdatum gezet op ${todayInAmsterdam()}.` : "Snapshotdatum NIET aangepast: er wacht nog iets op controle of er ontbreken producten."),
  );
}

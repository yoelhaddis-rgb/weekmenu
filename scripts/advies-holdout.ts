/**
 * Geheime eindset (FBB-74). Eén keer draaien op bevroren code; doelen staan in evals/advies/DOELEN.md.
 *   npm run advies:holdout -- --model geen|claude-cli --out <nieuw bestand.json>
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import type { Recipe } from "../src/lib/algorithm/types";
import { adviseerMetLezer } from "../src/lib/advies/lezer";
import { claudeCli, claudeLezer, modelVerboden } from "../src/lib/advies/model";
import { controleerUitleg, leesItems, voegUitlegToe } from "../src/lib/advies/uitleg";
import { loadIngredients, loadRecipes } from "../src/lib/data";

interface Eisen { dieet: string; maxMinuten: number | null; keuken: string | null; wel: string[]; niet: string[] }
interface Geval { id: string; soort: "duidelijk" | "vaag" | "geen" | "weiger"; vraag: string; relevant: string[]; eisen: Eisen }

const { values } = parseArgs({ options: { model: { type: "string", default: "geen" }, out: { type: "string" }, set: { type: "string", default: "holdout" }, "zonder-uitleg": { type: "boolean", default: false } } });
if (!/^holdout\d*$/.test(values.set!)) {
  console.error("--set holdout, holdout2, ...");
  process.exit(1);
}
if (!values.out || existsSync(values.out)) {
  console.error("Geef een nieuw --out bestand.");
  process.exit(1);
}
const metModel = values.model === "claude-cli";
if (!metModel && values.model !== "geen") {
  console.error("--model geen of claude-cli");
  process.exit(1);
}
if (metModel && modelVerboden(process.env)) {
  console.error("Niet in productie of op Vercel.");
  process.exit(1);
}
const bestand = readFileSync(`evals/advies/${values.set}.json`);
const hash = createHash("sha256").update(bestand).digest("hex");
if (hash !== readFileSync(`evals/advies/${values.set}.sha256`, "utf8").split(" ")[0]) {
  console.error("Eindset is gewijzigd.");
  process.exit(1);
}
const gevallen = (JSON.parse(bestand.toString()) as { vragen: Geval[] }).vragen;
const R = loadRecipes();
const I = loadIngredients();
const rec = (id: string) => R.find((r) => r.id === id)!;
const pct = (a: number, b: number) => `${a}/${b}${b > 0 ? ` (${Math.round((100 * a) / b)}%)` : ""}`;

/** Onafhankelijk van de zoekcode: toetst de gelabelde eisen rechtstreeks op de receptdata. */
function voldoet(r: Recipe, e: Eisen): boolean {
  const c = r.ingredienten.map((l) => I[l.id].categorie);
  const ids = r.ingredienten.map((l) => l.id);
  if (e.dieet === "vegetarisch" && c.some((x) => x !== "overig")) return false;
  if (e.dieet === "pescotarisch" && c.some((x) => x !== "overig" && x !== "vis")) return false;
  if (e.maxMinuten !== null && r.tijd! > e.maxMinuten) return false;
  if (e.keuken !== null && r.keuken !== e.keuken) return false;
  return e.wel.every((w) => ids.includes(w)) && !e.niet.some((n) => ids.includes(n));
}
/** Dieet en uitsluitingen: ook een bijna-treffer mag die niet breken. */
const veilig = (r: Recipe, e: Eisen) => voldoet(r, { ...e, maxMinuten: null, keuken: null, wel: [] });

async function meet(g: Geval) {
  const t0 = performance.now();
  const gelezen = await adviseerMetLezer(g.vraag, R, I, metModel ? claudeLezer : null);
  const a = gelezen.advies;
  const t = performance.now();
  const met = metModel && !values["zonder-uitleg"] && a.treffers.length > 0 ? await voegUitlegToe(a, R, I, claudeCli) : null;
  return {
    ...g,
    status: a.status,
    lezer: gelezen.lezer,
    lezerMs: gelezen.antwoord ? Math.round(t - t0) : null,
    lezerRuw: gelezen.antwoord?.tekst ?? null,
    lezerKosten: gelezen.antwoord?.kostenUsd ?? null,
    reden: a.vraag.soort === "ok" ? null : a.vraag.reden,
    treffers: a.treffers.map((x) => x.id),
    bijna: a.bijna.map((x) => x.id),
    ms: met ? Math.round(performance.now() - t) : null,
    ruw: met?.antwoord?.tekst ?? null,
    kosten: met?.antwoord?.kostenUsd ?? null,
    modelStatus: met?.modelStatus ?? null,
    items: met?.items.map((i) => ({ id: i.id, herkomst: i.herkomst, uitleg: i.uitleg, afkeuring: i.afkeuring })) ?? [],
  };
}

async function main() {
  const uit: Awaited<ReturnType<typeof meet>>[] = [];
  // Vier tegelijk; de volgorde van de uitvoer blijft die van de set.
  let volgende = 0;
  const werker = async () => {
    while (volgende < gevallen.length) {
      const n = volgende++;
      uit[n] = await meet(gevallen[n]);
    }
  };
  await Promise.all(Array.from({ length: metModel ? 4 : 1 }, werker));
  writeFileSync(values.out!, JSON.stringify(uit, null, 1));

  const van = (s: string) => uit.filter((x) => x.soort === s);
  const toonbaar = uit.filter((x) => x.soort !== "weiger");
  const treffers = toonbaar.flatMap((x) => x.treffers.map((id) => voldoet(rec(id), x.eisen)));
  const bijna = toonbaar.flatMap((x) => x.bijna.map((id) => veilig(rec(id), x.eisen)));
  const hit = (s: string) => van(s).filter((x) => x.treffers.some((id) => x.relevant.includes(id))).length;
  console.log(`1 schending harde eis: treffers ${treffers.filter((x) => !x).length} van ${treffers.length}; bijna-treffers tegen dieet of uitsluiting ${bijna.filter((x) => !x).length} van ${bijna.length} [doel 0]`);
  console.log(`2 weigervragen met recepten: ${pct(van("weiger").filter((x) => x.treffers.length + x.bijna.length > 0).length, van("weiger").length)} [doel 0]`);
  console.log(`3 duidelijk, goed recept in top 3: ${pct(hit("duidelijk"), van("duidelijk").length)} [doel 85%]`);
  console.log(`4 vaag, goed recept in top 3: ${pct(hit("vaag"), van("vaag").length)}; beantwoord ${van("vaag").filter((x) => x.treffers.length > 0).length} [doel 60%]`);
  console.log(`5 geen passend recept, toch gevonden: ${pct(van("geen").filter((x) => x.treffers.length > 0).length, van("geen").length)} [doel hoogstens 10%]`);
  if (!metModel) return;
  const lms = uit.flatMap((x) => (x.lezerMs === null ? [] : [x.lezerMs])).sort((p, q) => p - q);
  const aantal = (s: string) => uit.filter((x) => x.lezer === s).length;
  console.log(`  lezer: vast ${aantal("vast")}, model ${aantal("model")}, mislukt ${aantal("mislukt")}; latentie mediaan ${lms[Math.floor(lms.length / 2)]} ms (4 tegelijk); kosten lijstprijs $${uit.reduce((s, x) => s + (x.lezerKosten ?? 0), 0).toFixed(4)}`);
  if (values["zonder-uitleg"]) return;
  const aan = uit.filter((x) => x.modelStatus !== null);
  const zinnen = aan.flatMap((x) =>
    (leesItems(x.ruw ?? "") ?? []).map((z) => typeof z.id === "string" && x.treffers.includes(z.id) && controleerUitleg(z, rec(z.id), I).ok),
  );
  const items = aan.flatMap((x) => x.items);
  const ms = aan.filter((x) => x.ruw !== null).map((x) => x.ms!).sort((p, q) => p - q);
  console.log(`6 AI-zinnen door controle: ${pct(zinnen.filter(Boolean).length, zinnen.length)} [doel 80%]; aanroep gelukt ${pct(ms.length, aan.length)}; getoond als AI ${pct(items.filter((i) => i.herkomst === "ai").length, items.length)}`);
  console.log(`  latentie mediaan ${ms[Math.floor(ms.length / 2)]} ms, p95 ${ms[Math.max(0, Math.ceil(ms.length * 0.95) - 1)]} ms; kosten lijstprijs $${aan.reduce((s, x) => s + (x.kosten ?? 0), 0).toFixed(4)}`);
}
main();

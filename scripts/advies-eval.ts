/**
 * Vaste evaluatie van het receptadvies (FBB-74).
 *   npm run advies:eval                       zonder model (geen kosten, reproduceerbaar)
 *   npm run advies:eval -- --model claude-cli echte aanroepen via de bestaande lokale Claude-login
 *   npm run advies:eval -- --model mock       test alleen de leiding; GEEN modelmeting
 *   npm run advies:eval -- --herscoor <bestand.json>  bewaarde antwoorden opnieuw controleren, zonder aanroep
 * Met --out <bestand.json> worden ruwe resultaten bewaard.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { loadIngredients, loadRecipes } from "../src/lib/data";
import { plainName } from "../src/lib/demo";
import { claudeCli, modelVerboden } from "../src/lib/advies/model";
import { controleerUitleg, leesItems, voegUitlegToe, type Uitlegger } from "../src/lib/advies/uitleg";
import { adviseer, type Advies } from "../src/lib/advies/zoek";

interface Eis { dieet: string; maxMinuten: number | null; niet: string[]; wel: string[]; keuken?: string }
interface Geval { id: string; vraag: string; herkomst: string; status: Advies["status"]; relevant: string[]; eisen: Eis }

const { values } = parseArgs({ options: { model: { type: "string", default: "geen" }, out: { type: "string" }, herscoor: { type: "string" } } });
if (!["geen", "mock", "claude-cli"].includes(values.model!)) { console.error("--model: geen, mock of claude-cli"); process.exit(1); }
if (values.model === "claude-cli" && modelVerboden(process.env)) { console.error("Modelmodus is niet toegestaan in productie of op Vercel."); process.exit(1); }
const gevallen = (JSON.parse(readFileSync("evals/advies/vragen.json", "utf8")) as { vragen: Geval[] }).vragen;
const recepten = loadRecipes();
const ingredienten = loadIngredients();
const pct = (a: number, b: number) => (b === 0 ? "n.v.t." : `${a}/${b} (${Math.round((100 * a) / b)}%)`);
const mediaan = (x: number[]) => [...x].sort((a, b) => a - b)[Math.floor(x.length / 2)] ?? NaN;

/** Onafhankelijk van de zoekcode: toetst de handmatige eisen rechtstreeks op de ruwe receptdata. */
function voldoet(id: string, e: Eis): boolean {
  const r = recepten.find((x) => x.id === id);
  if (!r) return false;
  const cats = r.ingredienten.map((l) => ingredienten[l.id]?.categorie);
  if (e.dieet === "vegetarisch" && cats.some((c) => c !== "overig")) return false;
  if (e.dieet === "pescotarisch" && cats.some((c) => c !== "overig" && c !== "vis")) return false;
  if (e.maxMinuten !== null && !(r.tijd! <= e.maxMinuten)) return false;
  if (e.keuken && r.keuken !== e.keuken) return false;
  const ids = r.ingredienten.map((l) => l.id);
  return e.wel.every((w) => ids.includes(w)) && !e.niet.some((n) => ids.includes(n));
}

const mock: Uitlegger = async (invoer) => ({
  model: "mock",
  tekst: JSON.stringify({ items: (JSON.parse(invoer).recepten as { id: string; ingredienten: Record<string, string> }[]).map((r) => ({ id: r.id, ingredienten: Object.keys(r.ingredienten).slice(0, 2), keuken: true, dieet: true, tijd: true })) }),
});
const echt = values.model === "claude-cli";
const bewaard = values.herscoor ? (JSON.parse(readFileSync(values.herscoor, "utf8")) as { id: string; ruw: string | null; model: string }[]) : null;
if (bewaard && (values.model !== "geen" || values.out)) { console.error("--herscoor gaat niet samen met --model of --out"); process.exit(1); }
let huidig = "";
const herscoor: Uitlegger = async () => {
  const b = bewaard!.find((x) => x.id === huidig);
  if (!b?.ruw) throw new Error("geen bewaard antwoord");
  return { tekst: b.ruw, model: `bewaard (${b.model})` };
};
const uitlegger = bewaard ? herscoor : echt ? claudeCli : values.model === "mock" ? mock : null;

async function main() {
  const rijen = [];
  for (const g of gevallen) {
    huidig = g.id;
    const t0 = performance.now();
    const advies = adviseer(g.vraag, recepten, ingredienten);
    const zoekMs = performance.now() - t0;
    const t1 = performance.now();
    const met = await voegUitlegToe(advies, recepten, ingredienten, uitlegger);
    rijen.push({ g, advies, zoekMs, met, modelMs: performance.now() - t1 });
  }
  console.log(`Vragen: ${gevallen.length}; model: ${values.model}${values.model === "mock" ? " (MOCK: test alleen de leiding, geen modelkwaliteit)" : ""}\n`);
  console.log("== Zoeken (zonder AI) ==");
  for (const herkomst of ["FBB-75", "FBB-74"]) {
    const deel = rijen.filter((r) => r.g.herkomst === herkomst);
    const metRel = deel.filter((r) => r.g.relevant.length > 0);
    const geen = deel.filter((r) => r.g.relevant.length === 0);
    const eisRijen = deel.filter((r) => r.g.status === "gevonden" && (r.g.eisen.dieet !== "alles" || r.g.eisen.maxMinuten !== null || r.g.eisen.niet.length + r.g.eisen.wel.length > 0 || r.g.eisen.keuken !== undefined));
    const getoond = eisRijen.flatMap((r) => r.advies.treffers.map((t) => voldoet(t.id, r.g.eisen)));
    const ok = eisRijen.filter((r) => r.advies.vraag.soort === "ok" && r.advies.vraag.dieet === r.g.eisen.dieet && r.advies.vraag.maxMinuten === r.g.eisen.maxMinuten && JSON.stringify([...r.advies.vraag.niet].sort()) === JSON.stringify([...r.g.eisen.niet].sort()) && r.advies.vraag.keuken === (r.g.eisen.keuken ?? null) && (herkomst === "FBB-75" || (r.advies.vraag.wel.length === r.g.eisen.wel.length && r.advies.vraag.wel.every((w, n) => w.ids.includes(r.g.eisen.wel[n])))));
    const recall = metRel.reduce((s, r) => s + r.advies.treffers.filter((t) => r.g.relevant.includes(t.id)).length / Math.min(3, r.g.relevant.length), 0) / metRel.length;
    console.log(`${herkomst}: status juist ${pct(deel.filter((r) => r.advies.status === r.g.status).length, deel.length)}; hit@3 ${pct(metRel.filter((r) => r.advies.treffers.some((t) => r.g.relevant.includes(t.id))).length, metRel.length)}; recall@3 (t.o.v. haalbaar) ${recall.toFixed(2)}`);
    console.log(`  eisen juist gelezen (dieet, tijd, niet, keuken${herkomst === "FBB-75" ? "; gewenste ingrediënten niet gelabeld" : ", gewenste ingrediënten"}) ${pct(ok.length, eisRijen.length)}; getoonde recepten die aan de eisen voldoen ${pct(getoond.filter(Boolean).length, getoond.length)}; terecht geen exacte treffers ${pct(geen.filter((r) => r.advies.treffers.length === 0).length, geen.length)}, daarvan met bijna-treffers ${geen.filter((r) => r.advies.bijna.length > 0).length}`);
  }
  for (const r of rijen) {
    const hit = r.g.relevant.length === 0 || r.advies.treffers.some((t) => r.g.relevant.includes(t.id));
    if (r.advies.status !== r.g.status || !hit) console.log(`  MIS ${r.g.id} "${r.g.vraag}" verwacht ${r.g.status}, kreeg ${r.advies.status}: ${r.advies.treffers.map((t) => t.id).join(", ")}${r.advies.vraag.soort === "ok" ? "" : ` (${r.advies.vraag.reden})`}`);
  }
  console.log(`  zoektijd mediaan ${mediaan(rijen.map((r) => r.zoekMs)).toFixed(1)} ms\n`);

  if (!uitlegger) { console.log("== AI-uitleg ==\nNiet uitgevoerd (--model geen)."); }
  else {
    const aan = rijen.filter((r) => r.advies.treffers.length > 0);
    const items = aan.flatMap((r) => r.met.items.map((i) => ({ i, r })));
    // Ruwe modelkwaliteit: vóór onze controle, dus eerlijk over wat het model zelf deed.
    const ruw = aan.map((r) => {
      return { r, lijst: leesItems(r.met.antwoord?.tekst ?? "") ?? [] };
    });
    const ids = ruw.flatMap(({ r, lijst }) => lijst.map((x) => r.advies.treffers.some((t) => t.id === x.id)));
    const controle = ruw.flatMap(({ r, lijst }) => lijst.map((x) => { const rec = recepten.find((q) => q.id === x.id); return rec !== undefined && r.advies.treffers.some((t) => t.id === x.id) && controleerUitleg(x, rec, ingredienten).ok; }));
    console.log(`== Zelfde zoekresultaten: zonder AI en met AI (${bewaard ? "bewaarde antwoorden, geen nieuwe aanroep" : values.model}${echt || bewaard ? "" : ", GEEN modelmeting"}) ==`);
    console.log(`vragen met model: ${aan.length}; aanroep gelukt ${pct(aan.filter((r) => r.met.antwoord).length, aan.length)}`);
    console.log(`zelfde recepten en volgorde: zonder AI ${pct(aan.length, aan.length)} (per definitie); met AI ${pct(aan.filter((r) => JSON.stringify(r.met.items.map((i) => i.id)) === JSON.stringify(r.advies.treffers.map((t) => t.id))).length, aan.length)}`);
    console.log(`ruw modelantwoord: bestaande, gevonden ids ${pct(ids.filter(Boolean).length, ids.length)}; door broncontrole ${pct(controle.filter(Boolean).length, controle.length)}`);
    console.log(`getoond: AI-zin ${pct(items.filter(({ i }) => i.herkomst === "ai").length, items.length)}, vaste uitleg als terugval ${pct(items.filter(({ i }) => i.herkomst === "vast").length, items.length)}`);
    const bronLink = items.filter(({ i }) => i.href === `/demo/recept/${i.id}` && recepten.some((x) => x.id === i.id));
    console.log(`bronlink klopt: ${pct(bronLink.length, items.length)} (de app maakt de link, niet het model)`);
    const redenen = new Map<string, number>();
    for (const { i } of items) if (i.afkeuring) redenen.set(i.afkeuring, (redenen.get(i.afkeuring) ?? 0) + 1);
    console.log(`afkeuringen: ${[...redenen].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ×${n}`).join("; ") || "geen"}`);
    const gelukt = aan.filter((r) => r.met.antwoord);
    const ms = gelukt.map((r) => r.modelMs).sort((a, b) => a - b);
    if (echt && ms.length > 0) {
      const kosten = gelukt.map((r) => r.met.antwoord!.kostenUsd);
      console.log(`latentie mediaan ${Math.round(mediaan(ms))} ms, p95 ${Math.round(ms[Math.min(ms.length - 1, Math.ceil(ms.length * 0.95) - 1)])} ms (incl. opstarten van de CLI, n=${ms.length})`);
      console.log(`kosten volgens de CLI (lijstprijs; loopt via abonnement, geen losse rekening): ${kosten.every((k) => k !== undefined) ? `$${kosten.reduce((s: number, k) => s + k!, 0).toFixed(4)} totaal` : "onbekend"}; tokens in/uit ${gelukt.reduce((s, r) => s + (r.met.antwoord!.tokensIn ?? 0), 0)}/${gelukt.reduce((s, r) => s + (r.met.antwoord!.tokensUit ?? 0), 0)}`);
    } else console.log("latentie en kosten: niet gemeten");
  }
  if (values.out) writeFileSync(values.out, JSON.stringify(rijen.map((r) => ({ id: r.g.id, vraag: r.g.vraag, status: r.advies.status, treffers: r.advies.treffers.map((t) => t.id), model: values.model, modelStatus: r.met.modelStatus, modelMs: echt ? Math.round(r.modelMs) : null, kostenUsd: r.met.antwoord?.kostenUsd ?? null, ruw: r.met.antwoord?.tekst ?? null, items: r.met.items.map((i) => ({ id: i.id, herkomst: i.herkomst, uitleg: i.uitleg, bronnen: i.bronnen, afkeuring: i.afkeuring })), bronnen: r.advies.treffers.map((t) => recepten.find((x) => x.id === t.id)!).map((x) => ({ id: x.id, tijd: x.tijd, ingredienten: x.ingredienten.map((l) => plainName(ingredienten[l.id])) })) })), null, 1));
}
main();

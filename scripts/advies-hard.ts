/**
 * Harde set (FBB-75, 25 vragen): hele advies plus vergelijking van zoekmethoden. Geen model- of API-aanroepen:
 * embeddings komen als vaste volgorde uit de cache van FBB-75.  npm run advies:hard
 */
import { readFileSync } from "node:fs";
import type { Recipe } from "../src/lib/algorithm/types";
import { loadIngredients, loadRecipes } from "../src/lib/data";
import { adviseer, bm25 } from "../src/lib/advies/zoek";
import { STOPWOORDEN, woorden } from "../src/lib/advies/tekst";

interface Geval { id: string; vraag: string; relevant: string[]; filters: { vegetarisch?: boolean; pescotarisch?: boolean; max_minuten?: number; niet_ingredienten?: string[] } }
const R = loadRecipes();
const I = loadIngredients();
const gevallen = readFileSync("evals/advies/hard.jsonl", "utf8").trim().split("\n").map((l) => JSON.parse(l) as Geval);
const emb = (JSON.parse(readFileSync("evals/advies/embedding-volgorde.json", "utf8")) as { volgorde: Record<string, string[]> }).volgorde;
const ok = (r: Recipe, f: Geval["filters"]) => {
  const c = r.ingredienten.map((l) => I[l.id].categorie);
  return !(f.vegetarisch && c.some((x) => x !== "overig")) && !(f.pescotarisch && c.includes("vlees")) && !(f.max_minuten && r.tijd! > f.max_minuten) && !r.ingredienten.some((l) => f.niet_ingredienten?.includes(l.id));
};
const rel = gevallen.filter((g) => g.relevant.length > 0);
const geen = gevallen.filter((g) => g.relevant.length === 0);
const a = gevallen.map((g) => ({ g, a: adviseer(g.vraag, R, I) }));
const raak = (ids: string[], g: Geval) => ids.some((id) => g.relevant.includes(id));
const metT = a.filter((x) => x.g.relevant.length > 0 && x.a.treffers.length > 0);
const ids = (x: { id: string }[]) => x.map((t) => t.id);
console.log(`Hele advies, ${rel.length} vragen met een goed antwoord:`);
console.log(`  passend getoond: ${metT.length}, raak ${metT.filter((x) => raak(ids(x.a.treffers), x.g)).length}`);
console.log(`  niets: ${rel.length - metT.length}`);
for (const [naam, pak] of [["passend", (x: typeof a[number]) => ids(x.a.treffers)]] as const) {
  const alle = a.flatMap((x) => pak(x).map((id) => ok(R.find((r) => r.id === id)!, x.g.filters)));
  console.log(`  ${naam}: voldoet aan gelabelde eisen ${alle.filter(Boolean).length}/${alle.length}`);
}
console.log(`  geen passend recept bestaat (${geen.length}): passend getoond ${a.filter((x) => x.g.relevant.length === 0 && x.a.treffers.length > 0).length}`);

const lex = (g: Geval) => { const s = bm25(woorden(g.vraag).filter((w) => !STOPWOORDEN.has(w)), R, I); return [...R].sort((x, y) => s.get(y.id)! - s.get(x.id)! || x.id.localeCompare(y.id)).map((r) => r.id); };
const rrf = (x: string[], y: string[]) => [...x].sort((p, q) => 1 / (61 + x.indexOf(q)) + 1 / (61 + y.indexOf(q)) - 1 / (61 + x.indexOf(p)) - 1 / (61 + y.indexOf(p)) || p.localeCompare(q));
console.log(`\nZoekmethode (filters gegeven uit de labels, n=${rel.length}):`);
for (const [naam, f] of [["BM25", lex], ["embeddings", (g: Geval) => emb[g.id]], ["hybride", (g: Geval) => rrf(lex(g), emb[g.id])]] as const) {
  const top = rel.map((g) => f(g).filter((id) => ok(R.find((r) => r.id === id)!, g.filters)));
  const hit = (k: number) => top.filter((t, n) => raak(t.slice(0, k), rel[n])).length;
  const rec = top.reduce((s, t, n) => s + t.slice(0, 5).filter((id) => rel[n].relevant.includes(id)).length / rel[n].relevant.length, 0) / rel.length;
  console.log(`  ${naam.padEnd(11)} hit@3 ${hit(3)}/${rel.length}  hit@5 ${hit(5)}/${rel.length}  recall@5 ${rec.toFixed(2)}`);
}

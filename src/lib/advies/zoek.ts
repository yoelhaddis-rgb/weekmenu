import type { Ingredient, Recipe } from "../algorithm/types";
import { allowsRecipe } from "../diet";
import { plainName } from "../demo";
import { zoekzinnen } from "./uitbreiding";
import { stam, woorden } from "./tekst";
import { leesVraag, receptTekst, stamZin, type GelezenVraag, type Vraag } from "./vraag";

export const MAX_TREFFERS = 3;
export type Bron = "naam" | "keuken" | "ingredienten" | "vegetarisch" | "tijd" | "beschrijving" | "recepttekst" | "sfeer";
export interface Reden { bron: Bron; tekst: string }
export interface Treffer { id: string; naam: string; redenen: Reden[] }
export interface Bijna { id: string; naam: string; mist: string[] }
export interface Advies {
  status: "gevonden" | "sfeer" | "geen-resultaat" | "onduidelijk" | "niet-ondersteund";
  vraag: Vraag;
  treffers: Treffer[];
  /** Gerechten die alleen op tijd, keuken of een gewenst ingrediënt niet passen; nooit op dieet of uitgesloten ingrediënten. */
  bijna: Bijna[];
}

/** Samenstellingen die een ander product zijn dan wat iemand uitsluit. */
const ANDER_PRODUCT: [string, string][] = [["olijven", "olijfolie"], ["melk", "kokosmelk"]];

/** Een uitsluiting geldt ook voor samenstellingen (paprika → paprikapoeder); korte woorden alleen als heel woord (ui ≠ uit). */
/** Dieet en uitsluitingen: hier wijken we nooit van af, ook niet voor een "bijna". */
function veilig(r: Recipe, v: GelezenVraag, ingredienten: Record<string, Ingredient>): boolean {
  const tekst = v.nietWoorden.length > 0 ? ` ${stamZin(receptTekst(r, ingredienten))} ` : "";
  if (v.nietWoorden.some((w) => ANDER_PRODUCT.reduce((t, [uit, ander]) => (stam(uit) === w ? t.replaceAll(` ${stam(ander)} `, " ") : t), tekst).includes(w.length >= 4 ? w : ` ${w} `))) return false;
  return allowsRecipe(r, ingredienten, v.dieet, v.niet) && (v.dieet !== "vegetarisch" || r.vegetarisch);
}

const heeft = (r: Recipe, ids: string[]) => r.ingredienten.some((l) => ids.includes(l.id));

function gebreken(r: Recipe, v: GelezenVraag): string[] {
  const mist = v.wel.filter((g) => !heeft(r, g.ids)).map((g) => `bevat geen ${g.label}`);
  if (v.keuken && r.keuken !== v.keuken) mist.push(`is ${r.keuken}, niet ${v.keuken}`);
  if (v.maxMinuten !== null && !(r.tijd !== undefined && r.tijd <= v.maxMinuten))
    mist.push(r.tijd === undefined ? "bereidingstijd onbekend" : `duurt ${r.tijd} minuten in plaats van hoogstens ${v.maxMinuten}`);
  return mist;
}

/** BM25 (k1=1,5 en b=0,75, niet afgesteld op de evaluatieset) over naam, keuken, ingrediënten, beschrijving en stappen. */
export function bm25(termen: string[], recepten: Recipe[], ingredienten: Record<string, Ingredient>, uitgebreid = false): Map<string, number> {
  const docs = recepten.map((r) => woorden(`${receptTekst(r, ingredienten)} ${uitgebreid ? zoekzinnen(r.id).join(" ") : ""}`).map(stam));
  const gem = docs.reduce((s, d) => s + d.length, 0) / Math.max(1, docs.length);
  const scores = new Map<string, number>(recepten.map((r) => [r.id, 0]));
  for (const term of new Set(termen.map(stam))) {
    const tf = docs.map((d) => d.filter((w) => w === term).length);
    const df = tf.filter((n) => n > 0).length;
    const idf = Math.log(1 + (docs.length - df + 0.5) / (df + 0.5));
    recepten.forEach((r, i) => {
      if (tf[i] > 0) scores.set(r.id, scores.get(r.id)! + (idf * tf[i] * 2.5) / (tf[i] + 1.5 * (0.25 + (0.75 * docs[i].length) / gem)));
    });
  }
  return scores;
}

/** Elk herkend zoekwoord moet erin staan, heel of als einde van een samenstelling (kikkererwtencurry is een curry, currypoeder niet). */
function heeftZoekwoorden(r: Recipe, zoek: string[], ingredienten: Record<string, Ingredient>): boolean {
  if (zoek.length === 0) return true;
  const eigen = woorden(receptTekst(r, ingredienten)).map(stam);
  return zoek.map(stam).every((z) => eigen.some((w) => w === z || (z.length >= 3 && w.endsWith(z))));
}

function redenen(r: Recipe, v: GelezenVraag, ingredienten: Record<string, Ingredient>): Reden[] {
  const uit: Reden[] = [];
  const raak = [...new Set(v.wel.flatMap((g) => r.ingredienten.filter((l) => g.ids.includes(l.id)).map((l) => plainName(ingredienten[l.id]))))];
  if (raak.length > 0) uit.push({ bron: "ingredienten", tekst: `bevat ${raak.join(" en ")}` });
  if (v.niet.length > 0) uit.push({ bron: "ingredienten", tekst: `geen ${v.niet.map((id) => plainName(ingredienten[id])).join(" of ")} in de ingrediëntenlijst` });
  if (v.keuken) uit.push({ bron: "keuken", tekst: `keuken: ${r.keuken}` });
  if (v.dieet === "vegetarisch") uit.push({ bron: "vegetarisch", tekst: "vegetarisch (geen vlees of vis in de ingrediëntenlijst)" });
  if (v.dieet === "pescotarisch") uit.push({ bron: "ingredienten", tekst: "pescotarisch (geen vlees in de ingrediëntenlijst)" });
  if (v.maxMinuten !== null) uit.push({ bron: "tijd", tekst: `klaar in ${r.tijd} minuten` });
  if (v.sfeer.length > 0) uit.unshift({ bron: "sfeer", tekst: `suggestie op sfeer: ${[...v.zoek, ...v.sfeer].join(", ")}` });
  else if (v.zoek.length > 0) uit.push({ bron: "recepttekst", tekst: `gevonden in de recepttekst op ${v.zoek.map((z) => `“${z}”`).join(" en ")} (of een vorm daarvan)` });
  if (uit.length === 0) uit.push({ bron: "beschrijving", tekst: r.beschrijving ?? r.naam });
  return uit;
}

/** Volledig vast advies: vraag lezen, harde filters, en pas daarna volgorde. */
export function adviseer(tekst: string, recepten: Recipe[], ingredienten: Record<string, Ingredient>, max = MAX_TREFFERS): Advies {
  return adviseerGelezen(leesVraag(tekst, ingredienten), recepten, ingredienten, max);
}

/** Harde filters en volgorde voor een al gelezen vraag; tips van een model sturen alleen de volgorde bij sfeer. */
export function adviseerGelezen(
  vraag: Vraag, recepten: Recipe[], ingredienten: Record<string, Ingredient>, max = MAX_TREFFERS, tips: { kandidaten: string[]; zoekwoorden: string[] } = { kandidaten: [], zoekwoorden: [] },
): Advies {
  if (vraag.soort !== "ok") return { status: vraag.soort, vraag, treffers: [], bijna: [] };
  const toegestaan = recepten.filter((r) => veilig(r, vraag, ingredienten));
  const score = bm25([...vraag.zoek, ...vraag.sfeer, ...(vraag.sfeer.length > 0 ? tips.zoekwoorden.flatMap(woorden) : []), ...vraag.wel.map((g) => g.label).flatMap(woorden)], recepten, ingredienten, vraag.sfeer.length > 0);
  const plaats = new Map(vraag.sfeer.length > 0 ? tips.kandidaten.map((id, n) => [id, n] as const) : []);
  const volgorde = (a: Recipe, b: Recipe) => (plaats.get(a.id) ?? 999) - (plaats.get(b.id) ?? 999) || score.get(b.id)! - score.get(a.id)! || (a.tijd ?? 999) - (b.tijd ?? 999) || a.id.localeCompare(b.id);
  const relevant = (r: Recipe) => vraag.sfeer.length > 0 ? (plaats.size > 0 ? plaats.has(r.id) : score.get(r.id)! > 0) : heeftZoekwoorden(r, vraag.zoek, ingredienten);
  const treffers = toegestaan
    .filter((r) => gebreken(r, vraag).length === 0 && relevant(r))
    .sort(volgorde)
    .slice(0, max)
    .map((r) => ({ id: r.id, naam: r.naam, redenen: redenen(r, vraag, ingredienten) }));
  if (treffers.length > 0) return { status: vraag.sfeer.length > 0 ? "sfeer" : "gevonden", vraag, treffers, bijna: [] };
  const bijna = toegestaan
    .map((r) => ({ r, mist: gebreken(r, vraag) }))
    .filter(({ r, mist }) => mist.length === 1 && relevant(r))
    // Het gewenste ingrediënt behouden is meer waard dan de tijd.
    .sort((a, b) => Number(b.r.ingredienten.some((l) => vraag.wel.some((g) => g.ids.includes(l.id)))) - Number(a.r.ingredienten.some((l) => vraag.wel.some((g) => g.ids.includes(l.id)))) || volgorde(a.r, b.r))
    .slice(0, MAX_TREFFERS)
    .map(({ r, mist }) => ({ id: r.id, naam: r.naam, mist }));
  return { status: "geen-resultaat", vraag, treffers: [], bijna };
}

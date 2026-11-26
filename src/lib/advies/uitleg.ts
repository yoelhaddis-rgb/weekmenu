import type { Ingredient, Recipe } from "../algorithm/types";
import { plainName } from "../demo";
import { pickHref } from "../recipe-detail";
import type { Advies, Bron, Treffer } from "./zoek";

export interface ModelAntwoord { tekst: string; model: string; tokensIn?: number; tokensUit?: number; kostenUsd?: number }
export type Uitlegger = (invoer: string, signal: AbortSignal) => Promise<ModelAntwoord>;
export interface AdviesItem extends Treffer { href: string; uitleg: string; herkomst: "ai" | "vast"; bronnen: Bron[]; afkeuring?: string }
export interface AdviesMetUitleg {
  items: AdviesItem[];
  modelStatus: "gebruikt" | "deels" | "afgekeurd" | "mislukt" | "niet-beschikbaar" | "niet-nodig";
  antwoord?: ModelAntwoord;
}

export const MODEL_TIMEOUT_MS = 30_000;

export const SYSTEEM = `Je kiest per gevonden recept welke feiten het meest zeggen over waarom het bij de eisen past. De app schrijft zelf de zin.
Je krijgt JSON met eisen en recepten. Antwoord met alleen JSON: {"items":[{"id":"<recept-id>","ingredienten":["<ingrediënt-id>"],"keuken":true|false,"dieet":true|false,"tijd":true|false}]}.
ingredienten: 1 tot 4 verschillende ids uit dat recept; eerst wat in de eisen genoemd is, daarna wat het gerecht typeert. Geen olie, ui of knoflook tenzij gevraagd.
keuken, dieet en tijd: true als dat feit helpt. Schrijf geen andere velden.`;

/** Alleen de gevonden recepten en de vast gelezen eisen; de ruwe vraag van de bezoeker gaat nooit naar het model. */
export function modelInvoer(advies: Advies, recepten: Recipe[], ingredienten: Record<string, Ingredient>): string {
  const v = advies.vraag;
  return JSON.stringify({
    eisen: v.soort === "ok" ? { dieet: v.dieet, maxMinuten: v.maxMinuten, keuken: v.keuken, wel: v.wel.map((g) => g.label) } : {},
    recepten: advies.treffers.map((t) => {
      const r = recepten.find((x) => x.id === t.id)!;
      return { id: r.id, naam: r.naam, keuken: r.keuken, vegetarisch: r.vegetarisch, tijd: r.tijd, ingredienten: Object.fromEntries(r.ingredienten.map((l) => [l.id, plainName(ingredienten[l.id])])), beschrijving: r.beschrijving };
    }),
  });
}

const opsomming = (x: string[]) => (x.length <= 1 ? x.join("") : `${x.slice(0, -1).join(", ")} en ${x[x.length - 1]}`);
const hoofdletter = (t: string) => `${t.charAt(0).toUpperCase()}${t.slice(1)}`;

/** Het model kiest alleen velden van het eigen recept; de zin en elk feit erin komen van de app. Vrije tekst wordt genegeerd. */
export function controleerUitleg(
  item: { id: unknown; ingredienten?: unknown; keuken?: unknown; dieet?: unknown; tijd?: unknown },
  recept: Recipe,
  ingredienten: Record<string, Ingredient>,
): { ok: true; zin: string; bronnen: Bron[] } | { ok: false; reden: string } {
  const nee = (reden: string) => ({ ok: false as const, reden });
  if (item.id !== recept.id) return nee("ander recept");
  if (typeof item.keuken !== "boolean" || typeof item.dieet !== "boolean" || typeof item.tijd !== "boolean") return nee("vorm");
  const keuze = item.ingredienten;
  if (!Array.isArray(keuze) || keuze.length < 1 || keuze.length > 4 || new Set(keuze).size !== keuze.length) return nee("ingrediëntkeuze");
  const eigen = new Set(recept.ingredienten.map((l) => l.id));
  if (!keuze.every((id) => typeof id === "string" && eigen.has(id) && Object.hasOwn(ingredienten, id))) return nee("vreemd ingrediënt");

  const vegetarisch = item.dieet && recept.vegetarisch && recept.ingredienten.every((l) => ingredienten[l.id]?.categorie === "overig");
  const tijd = item.tijd && recept.tijd !== undefined;
  const keuken = `${recept.keuken.charAt(0).toUpperCase()}${recept.keuken.slice(1)}`;
  const begin = [...(vegetarisch ? ["vegetarisch"] : []), ...(item.keuken ? [keuken] : []), "gerecht"].join(" ");
  const zin = `${hoofdletter(begin)} met ${opsomming(keuze.map((id: string) => plainName(ingredienten[id])))}${tijd ? `; klaar in ${recept.tijd} minuten` : ""}.`;
  const bronnen: Bron[] = [...(item.keuken ? ["keuken" as const] : []), "ingredienten", ...(vegetarisch ? ["vegetarisch" as const] : []), ...(tijd ? ["tijd" as const] : [])];
  return { ok: true, zin, bronnen };
}

export function vasteUitleg(t: Treffer): string {
  const tekst = t.redenen.map((r) => r.tekst.replace(/\.$/, "")).join("; ");
  return `${tekst.charAt(0).toUpperCase()}${tekst.slice(1)}.`;
}

const vastItem = (t: Treffer): AdviesItem => ({ ...t, href: pickHref(`/demo/recept/${t.id}`, []), uitleg: vasteUitleg(t), herkomst: "vast", bronnen: [...new Set(t.redenen.map((r) => r.bron))] });

export function leesItems(tekst: string): { id: unknown }[] | null {
  try {
    const data = JSON.parse(tekst.trim().replace(/^```(?:json)?\s*|\s*```$/g, ""));
    if (!data || !Array.isArray(data.items)) return null;
    return data.items.filter((x: unknown) => typeof x === "object" && x !== null);
  } catch {
    return null;
  }
}

/** Het model mag alleen de zin per recept vervangen: de lijst, volgorde, links en eisen liggen al vast. */
export async function voegUitlegToe(
  advies: Advies, recepten: Recipe[], ingredienten: Record<string, Ingredient>, uitlegger: Uitlegger | null, timeoutMs = MODEL_TIMEOUT_MS,
): Promise<AdviesMetUitleg> {
  const vast = advies.treffers.map(vastItem);
  if (vast.length === 0) return { items: [], modelStatus: "niet-nodig" };
  if (!uitlegger) return { items: vast, modelStatus: "niet-beschikbaar" };
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let antwoord: ModelAntwoord;
  try {
    const wacht = new Promise<never>((_, reject) => {
      timer = setTimeout(() => { controller.abort(); reject(new Error("timeout")); }, timeoutMs);
    });
    antwoord = await Promise.race([uitlegger(modelInvoer(advies, recepten, ingredienten), controller.signal), wacht]);
  } catch {
    return { items: vast, modelStatus: "mislukt" };
  } finally {
    clearTimeout(timer);
  }
  const ruw = leesItems(antwoord.tekst);
  if (!ruw) return { items: vast.map((i) => ({ ...i, afkeuring: "geen geldige JSON" })), modelStatus: "afgekeurd", antwoord };
  const items = vast.map((item): AdviesItem => {
    const zelfde = ruw.filter((x) => x.id === item.id);
    if (zelfde.length !== 1) return { ...item, afkeuring: zelfde.length === 0 ? "ontbreekt" : "dubbel" };
    const oordeel = controleerUitleg(zelfde[0], recepten.find((r) => r.id === item.id)!, ingredienten);
    return oordeel.ok ? { ...item, uitleg: oordeel.zin, bronnen: oordeel.bronnen, herkomst: "ai" } : { ...item, afkeuring: oordeel.reden };
  });
  const ai = items.filter((i) => i.herkomst === "ai").length;
  return { items, modelStatus: ai === items.length ? "gebruikt" : ai > 0 ? "deels" : "afgekeurd", antwoord };
}

import type { BonusActie, BonusWeek } from "./bonus";

/**
 * Matcht bonusacties (uit src/lib/bonus.ts) op onze producten. Regel: liever te weinig zeker dan fout.
 * Alleen acties voor één stuk geven een bonusprijs; meerstuks, bezorging en onbekende acties nooit.
 */

export interface MatchProduct {
  id: string;
  naam: string;
  size: number;
  price: number;
  ingredient: string;
}

export type MatchStatus = "zeker" | "twijfel" | "genegeerd";

export interface BonusMatch {
  product: MatchProduct;
  actie: BonusActie;
  status: MatchStatus;
  /** Voorgestelde bonusprijs; bij "zeker" altijd gezet, bij "twijfel" alleen als hij uit te rekenen is, bij "genegeerd" nooit. */
  bonusPrice?: number;
  reden: string;
}

const NORMAL_PRICE_TOLERANCE = 0.35;

const stripAccents = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "");
const cents = (euro: number) => Math.round(euro * 100);

/**
 * Eén hoeveelheid uit een naam of inhoudsregel. "vast" (500 g, per stuk, 2 stuks), "ca" (variabel gewicht),
 * "multi" (2 x 500 g: totaal 1000) en "bereik" (350-450 g). Alleen "vast" kan zeker zijn.
 */
interface Quantity {
  soort: "vast" | "ca" | "multi" | "bereik";
  /** Totaal in g, ml of stuks; bij een bereik de ondergrens. */
  amount: number;
  max?: number;
}

const UNIT = "(kilo|kg|gram|gr|g|ml|cl|liter|l|stuks|stuk)";
const NUM = "(\\d+(?:[.,]\\d+)?)";
/** Eén parser voor naam én inhoudsregel: vermenigvuldiging, bereik, ca. en een gewone hoeveelheid, in die volgorde. */
const QUANTITY_RE = new RegExp(
  `(\\bca\\.? ?)?(?:(\\d+) ?x ?${NUM} ?${UNIT}|${NUM} ?- ?${NUM} ?${UNIT}|${NUM} ?${UNIT})\\b|\\bper stuk\\b`,
  "gi",
);

function toBase(value: string, unit: string): number {
  const n = Number(value.replace(",", "."));
  switch (unit.toLowerCase()) {
    case "kilo":
    case "kg":
    case "liter":
    case "l":
      return n * 1000;
    case "cl":
      return n * 10;
    default:
      return n;
  }
}

/** Alle hoeveelheden in een tekst: "2 x 500 g" -> multi 1000, "ca. 400 g" -> ca 400, "350-450 g" -> bereik, "per stuk" -> 1. */
export function parseQuantities(text: string): Quantity[] {
  const found: Quantity[] = [];
  for (const m of text.matchAll(QUANTITY_RE)) {
    if (m[0].toLowerCase() === "per stuk") found.push({ soort: "vast", amount: 1 });
    else if (m[2] !== undefined) found.push({ soort: "multi", amount: Number(m[2]) * toBase(m[3], m[4]) });
    else if (m[5] !== undefined) found.push({ soort: "bereik", amount: toBase(m[5], m[7]), max: toBase(m[6], m[7]) });
    else found.push({ soort: m[1] ? "ca" : "vast", amount: toBase(m[8], m[9]) });
  }
  return found;
}

const stripQuantities = (text: string) => text.replace(QUANTITY_RE, " ");

const SIZE_LINE_RE = new RegExp(`^(?:${QUANTITY_RE.source})$`, "i");
/** Een gewone inhoudsregel: de hele regel is precies één hoeveelheid volgens dezelfde parser ("500 g", "per stuk", "2x500g", "ca. 480 g"). */
export const isSizeLine = (line: string) => SIZE_LINE_RE.test(line.trim());

/** Alle hoeveelheden die in onze productnaam staan (400 g, 1 kg, (3 stuks), per stuk); anders de ruwe size. */
function ourAmounts(p: MatchProduct): number[] {
  const found = parseQuantities(p.naam).filter((q) => q.soort !== "bereik").map((q) => q.amount);
  return found.length > 0 ? found : [p.size];
}

const words = (s: string) => stripAccents(s.toLowerCase()).replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter(Boolean);

/** Naamwoorden zonder hoeveelheden. Woorden tussen haakjes tellen mee ("(eetrijp)", "(voorgesneden)"): die bepalen de variant. */
function tokens(naam: string): string[] {
  return words(stripQuantities(naam.replace(/[()]/g, " ")));
}

/** De variant: de woorden tussen haakjes, zonder hoeveelheden ("AH Avocado (eetrijp)" -> eetrijp; "(2 stuks)" -> niets). */
function variantTokens(naam: string): string[] {
  return words(stripQuantities([...naam.matchAll(/\(([^)]*)\)/g)].map((m) => m[1]).join(" ")));
}

/** Woorden zonder onderscheidende betekenis in een productnaam. */
const STOPWOORDEN = new Set(["de", "het", "een", "en", "met", "van", "in", "op", "voor"]);

/**
 * Mag de eigenaar dit twijfelgeval met --accept schrijven? Alleen als de variant en de verpakking dezelfde zijn.
 * Variant: elk woord tussen haakjes in de AH-naam staat in onze naam, en andersom; daarna moeten alle onderscheidende woorden
 * (zonder hoeveelheden en stopwoorden) aan beide kanten gelijk zijn. Verpakking: elke hoeveelheid uit de actie
 * is gelijk aan de onze ("vast"), of een ca.-gewicht binnen 10% (getest); een vermenigvuldiging (2 x 500 g), een bereik,
 * een andere hoeveelheid of geen hoeveelheid bij een vaste prijs is nooit goed genoeg. Geeft de reden van weigeren, of undefined.
 */
export function acceptBlocker(actie: BonusActie, p: MatchProduct): string | undefined {
  if (actie.uitgesloten !== undefined) return `uitgesloten (${actie.uitgesloten})`;
  if (!isEnkel(actie.soort)) return `geen actie voor één stuk (${actie.actietekst})`;
  // Een vaste actieprijs hoort bij één verpakking; ons product met een variabel gewicht (ca.) heeft geen vaste verpakking.
  if (actie.soort === "enkel-prijs" && heeftCaGewicht(p)) return `vaste actieprijs (${actie.actietekst}), maar "${p.naam}" heeft een variabel gewicht (ca.)`;
  // "Alle <merk> <bereik>": de actie geldt voor elk product van het merk binnen het bereik; alleen zonder voorwaarde of voetnoot.
  if (matchName(actie, p).bereik) {
    if (actie.voetnoot === true || actie.voorwaarde === true) return `assortiment met voetnoot of voorwaarde`;
    return undefined;
  }
  const ahWords = new Set(tokens(actie.naam));
  const ourWords = new Set(tokens(p.naam));
  const ahVariant = variantTokens(actie.naam).filter((t) => !ourWords.has(t));
  const ourVariant = variantTokens(p.naam).filter((t) => !ahWords.has(t));
  if (ahVariant.length > 0 || ourVariant.length > 0) {
    return `andere variant (${[...ahVariant, ...ourVariant].join(", ")}) dan "${p.naam}"`;
  }
  // Ook buiten de haakjes: na weglaten van hoeveelheden en stopwoorden moeten beide namen precies dezelfde woorden hebben.
  // Een merkprefix die aan beide kanten staat valt vanzelf weg; elk extra of ontbrekend woord ("geel") is een ander product.
  const ahExtra = [...ahWords].filter((t) => !ourWords.has(t) && !STOPWOORDEN.has(t));
  const ourExtra = [...ourWords].filter((t) => !ahWords.has(t) && !STOPWOORDEN.has(t));
  if (ahExtra.length > 0 || ourExtra.length > 0) {
    return `andere variant of ander product (woorden: ${[...ahExtra, ...ourExtra].join(", ")}) dan "${p.naam}"`;
  }
  const inhoud = checkInhoud(actie, p);
  if (inhoud === "mismatch" || inhoud === "onzeker") return `inhoud of verpakking past niet bij "${p.naam}"`;
  // Zonder inhoud weten we niet welke verpakking bedoeld is (300 g, 500 g of 1 kg): nooit met --accept.
  if (inhoud === "afwezig") return `inhoud niet genoemd, verpakking onbekend voor "${p.naam}"`;
  return undefined;
}

const isEnkel = (soort: BonusActie["soort"]) => soort === "enkel-prijs" || soort === "enkel-procent" || soort === "enkel-korting";

/** Heeft ons product een variabel gewicht ("AH Zalmfilet ca. 310 g")? */
const heeftCaGewicht = (p: MatchProduct) => parseQuantities(p.naam).some((q) => q.soort === "ca");

const hasInhoud = (actie: BonusActie) => actie.inhoud !== undefined || parseQuantities(actie.naam).length > 0;

const isSamengesteld = (actie: BonusActie) =>
  actie.voetnoot === true || actie.voorwaarde === true || /,| of | en |\*|m\.u\.v|\bvan de\b|versafdeling|zelfbediening|\bt\/m\b/i.test(actie.naam);

type NameLevel = {
  level: "zeker" | "twijfel" | "geen";
  exact: boolean;
  key: string;
  /** Gevonden via "Alle <merk> <naamwoord> <bereik>" (zie alleBereik); nooit zeker. */
  bereik?: boolean;
};

/** De tekst tussen haakjes bij een "Alle ..."-regel ("Alle AH Biologisch (groente)") als losse woorden; die tekst is betekenisvol. */
function qualifierTokens(naam: string): string[] {
  const inBrackets = [...naam.matchAll(/\(([^)]*)\)/g)].map((m) => m[1]).join(" ");
  return words(inBrackets);
}

function matchName(actie: BonusActie, p: MatchProduct): NameLevel {
  const alle = /^alle /i.test(actie.naam);
  // Bij "Alle ..." is de tekst tussen haakjes een kwalificatie (zie hieronder), geen deel van de naam.
  const a = tokens(alle ? actie.naam.replace(/^alle /i, "").replace(/\(.*?\)/g, " ") : actie.naam);
  const b = tokens(p.naam);
  // "Alle <assortiment> (kwalificatie)": het product moet duidelijk bij de kwalificatie passen (in naam of ingrediënt), anders geen match.
  if (alle) {
    const q = qualifierTokens(actie.naam);
    const known = new Set([...b, ...tokens(p.ingredient)]);
    if (q.length > 0 && !q.every((t) => known.has(t))) return { level: "geen", exact: false, key: b.join(" ") };
  }
  const key = b.join(" ");
  const withoutAh = (t: string[]) => t.filter((x) => x !== "ah");
  const a2 = withoutAh(a);
  const b2 = withoutAh(b);
  if (a2.length === 0) return { level: "geen", exact: false, key };
  const equal = a.length === b.length && a.every((t, i) => t === b[i]);
  const prefix = alle && a.length <= b.length && a.every((t, i) => t === b[i]);
  let level: NameLevel["level"] = "geen";
  // Een merk-/assortimentsprefix ("Alle Mutti") zonder inhoud in de actie is te breed om zeker te zijn.
  // Een "Alle <merk/assortiment>"-regel is nooit zeker: we weten niet welke producten eronder vallen.
  if (equal || prefix) level = alle || isSamengesteld(actie) || (!equal && !hasInhoud(actie)) ? "twijfel" : "zeker";
  else if (a2.every((t) => b2.includes(t)) || b2.every((t) => a2.includes(t))) level = "twijfel";
  // Tekst tussen haakjes in de AH-naam ("(eetrijp)", "(2 x 500 g)") is een kwalificatie: alleen zeker als onze naam dezelfde woorden heeft.
  const q = qualifierTokens(actie.naam);
  const ours = new Set(words(p.naam));
  if (level === "zeker" && q.length > 0 && !q.every((t) => ours.has(t))) level = "twijfel";
  if (level === "geen" && alle && alleBereik(actie, p, a)) return { level: "twijfel", exact: false, key, bereik: true };
  return { level, exact: equal, key };
}

/**
 * "Alle Heinz basistomatenproducten 130-520 gram" tegen "Heinz Tomaten blokjes naturel 390 g": het merk is het eerste woord
 * van onze naam, elk ander AH-woord staat in onze naam of bevat een woord van ons (samenstelling: basisTOMATENproducten),
 * de actie noemt alleen een bereik en onze verpakking valt erin. Dan hooguit twijfel.
 */
function alleBereik(actie: BonusActie, p: MatchProduct, a: string[]): boolean {
  const found = [...(actie.inhoud ? parseQuantities(actie.inhoud) : []), ...parseQuantities(actie.naam)];
  if (found.length === 0 || !found.every((q) => q.soort === "bereik")) return false;
  const b = tokens(p.naam);
  const [merk, ...rest] = a;
  if (merk === undefined || merk !== b[0] || rest.length === 0) return false;
  const ours = b.slice(1).filter((t) => t.length >= 4);
  if (!rest.every((r) => b.includes(r) || ours.some((o) => r.includes(o)))) return false;
  return checkInhoud(actie, p) === "onzeker";
}

/** "onzeker": past alleen via een bereik of een vermenigvuldiging (2 x 500 g); "ca": variabel gewicht. Beide nooit zeker. */
type InhoudCheck = "ok" | "onzeker" | "ca" | "mismatch" | "afwezig";

/** Eén hoeveelheid uit de actie (inhoudsregel of naam) tegen onze verpakking. */
function checkAmount(found: Quantity, ours: number[]): InhoudCheck {
  switch (found.soort) {
    case "vast":
      return ours.includes(found.amount) ? "ok" : "mismatch";
    case "ca":
      // Ook bij "ca." vergelijken we het gewicht: ca. 250 g past niet bij onze 400 g. Binnen 10% noemen we het "ca".
      return ours.some((x) => Math.abs(x - found.amount) <= found.amount * 0.1) ? "ca" : "mismatch";
    case "multi":
      // 2 x 500 g vergelijken we op het totaal (1000 g); ook als dat past is het een andere verpakking dan de onze.
      return ours.includes(found.amount) ? "onzeker" : "mismatch";
    case "bereik":
      return ours.some((x) => x >= found.amount && x <= (found.max ?? found.amount)) ? "onzeker" : "mismatch";
  }
}

/**
 * Dezelfde parser en controle voor de inhoudsregel én de naam; de strengste uitkomst wint. Een vermenigvuldiging of bereik
 * ("onzeker") wint altijd van een passend ca.-gewicht: "ca. 500 g" + "2 x 250 g" is niet onze ene verpakking van 500 g.
 */
function checkInhoud(actie: BonusActie, p: MatchProduct): InhoudCheck {
  const ours = ourAmounts(p);
  const found = [...(actie.inhoud ? parseQuantities(actie.inhoud) : []), ...parseQuantities(actie.naam)];
  const results = found.map((q) => checkAmount(q, ours));
  for (const r of ["mismatch", "onzeker", "ca", "ok"] as const) if (results.includes(r)) return r;
  return "afwezig";
}

function computePrice(actie: BonusActie, p: MatchProduct): number | undefined {
  let price: number | undefined;
  if (actie.soort === "enkel-prijs" && actie.actieprijs !== undefined) price = actie.actieprijs;
  if (actie.soort === "enkel-procent" && actie.procent !== undefined && actie.procent > 0 && actie.procent < 100) {
    price = Math.round((cents(p.price) * (100 - actie.procent)) / 100) / 100;
  }
  if (actie.soort === "enkel-korting" && actie.kortingEuro !== undefined) price = (cents(p.price) - cents(actie.kortingEuro)) / 100;
  if (price === undefined || !Number.isFinite(price) || price <= 0 || price >= p.price) return undefined;
  return Number(price.toFixed(2));
}

function judge(actie: BonusActie, p: MatchProduct, name: NameLevel): BonusMatch | null {
  if (name.level === "geen") return null;
  if (actie.uitgesloten !== undefined) {
    return { product: p, actie, status: "genegeerd", reden: `genegeerd (${actie.uitgesloten})` };
  }
  if (actie.soort !== "enkel-prijs" && actie.soort !== "enkel-procent" && actie.soort !== "enkel-korting") {
    return { product: p, actie, status: "genegeerd", reden: `genegeerd (${actie.soort}: ${actie.actietekst})` };
  }
  const twijfel = (reden: string, withPrice: boolean): BonusMatch => {
    const bonusPrice = withPrice ? computePrice(actie, p) : undefined;
    return { product: p, actie, status: "twijfel", reden, ...(bonusPrice !== undefined && { bonusPrice }) };
  };
  // Een vaste actieprijs ("voor 6.99") geldt voor een vaste verpakking; ons product met "ca." heeft die niet.
  if (actie.soort === "enkel-prijs" && heeftCaGewicht(p)) return twijfel("vaste actieprijs, maar ons product heeft een variabel gewicht (ca.)", false);
  const inhoud = checkInhoud(actie, p);
  if (inhoud === "mismatch") return twijfel("inhoud past niet bij onze verpakking", false);
  if (actie.soort === "enkel-prijs" && inhoud === "ca") return twijfel("variabel gewicht (ca.), prijs geldt niet voor onze verpakking", false);
  const inhoudPast = inhoud === "ok" || inhoud === "onzeker" || actie.soort !== "enkel-prijs";
  if (name.bereik) return twijfel("assortiment met inhoudsbereik; onze verpakking valt erin, controleer of ons product eronder valt", inhoudPast);
  if (name.level === "twijfel") return twijfel(isSamengesteld(actie) ? "samengesteld assortiment, voetnoot of voorwaarde" : (/^alle /i.test(actie.naam) && !hasInhoud(actie)) ? "assortiment zonder inhoud, te breed" : "naam past maar deels", inhoudPast);
  if (inhoud === "ca") return twijfel("variabel gewicht (ca.), nooit zeker", true);
  if (inhoud === "onzeker") return twijfel("inhoud is een bereik of een meervoudige verpakking (N x), nooit zeker", true);
  // Zonder inhoud weten we niet voor welke verpakking de actie geldt; ook een procent of korting is dan nooit zeker.
  if (inhoud === "afwezig") return twijfel("inhoud niet genoemd, verpakking onbekend", true);

  const bonusPrice = computePrice(actie, p);
  if (bonusPrice === undefined) return twijfel(`bonusprijs niet geldig onder onze prijs ${p.price}`, false);
  // Een twijfelreden van de parser (onbekende regel in de kop) maakt een verder zekere match hooguit twijfel.
  if (actie.twijfel !== undefined) return twijfel(actie.twijfel, true);
  if (actie.normalePrijs !== undefined && Math.abs(actie.normalePrijs - p.price) / p.price > NORMAL_PRICE_TOLERANCE) {
    return twijfel(`normale prijs op ah.nl ${actie.normalePrijs} wijkt sterk af van de onze ${p.price}`, false);
  }
  return { product: p, actie, status: "zeker", bonusPrice, reden: "naam en inhoud komen overeen" };
}

/** Eén resultaat per product dat bij minstens één actie hoort; producten zonder match komen er niet in. */
export function matchBonuses(acties: BonusActie[], producten: MatchProduct[]): BonusMatch[] {
  const perProduct = new Map<string, BonusMatch[]>();
  for (const actie of acties) {
    if (actie.soort === "bezorging") continue;
    const levels = producten.map((p) => ({ p, name: matchName(actie, p) })).filter((x) => x.name.level !== "geen");
    // Zelfde naam in meerdere verpakkingen: de inhoud beslist; zonder inhoud kunnen we niet kiezen.
    const groups = new Map<string, typeof levels>();
    for (const l of levels) if (l.name.exact) groups.set(l.name.key, [...(groups.get(l.name.key) ?? []), l]);
    const dropped = new Set<string>();
    const ambiguous = new Set<string>();
    for (const group of groups.values()) {
      if (group.length < 2) continue;
      const ok = group.filter((g) => checkInhoud(actie, g.p) === "ok");
      if (ok.length > 0) group.filter((g) => !ok.includes(g)).forEach((g) => dropped.add(g.p.id));
      else group.forEach((g) => ambiguous.add(g.p.id));
    }
    for (const { p, name } of levels) {
      if (dropped.has(p.id)) continue;
      const match = judge(actie, p, ambiguous.has(p.id) ? { ...name, level: "twijfel" } : name);
      if (!match) continue;
      if (ambiguous.has(p.id) && match.status === "zeker") continue;
      perProduct.set(p.id, [...(perProduct.get(p.id) ?? []), match]);
    }
  }
  return [...perProduct.values()].map(pickBest);
}

function pickBest(matches: BonusMatch[]): BonusMatch {
  const zeker = matches.filter((m) => m.status === "zeker");
  if (zeker.length > 0) {
    if (zeker.every((m) => m.bonusPrice === zeker[0].bonusPrice)) return zeker[0];
    return { ...zeker[0], status: "twijfel", bonusPrice: undefined, reden: "meerdere acties met verschillende prijzen" };
  }
  return matches.find((m) => m.status === "twijfel") ?? matches[0];
}

const BONUS_FIELDS = /, "bonus(?:Price|GeldigVanaf|GeldigTot)": (?:"[^"]*"|-?\d+(?:\.\d+)?)/g;

/**
 * Zet bonusvelden in de tekst van producten.json (direct na `price`) en haalt verlopen bonusvelden weg
 * (alleen als de einddatum voor vandaag ligt). Loopt er nog een bonus van een andere periode (einddatum vandaag of later),
 * dan blijft dat product ongemoeid en komt het in `pending` (er is één bonus per product). De rest van de opmaak blijft ongemoeid.
 */
export function applyBonuses(
  fileText: string,
  updates: { id: string; bonusPrice: number }[],
  week: BonusWeek,
  today: string,
): { text: string; verwijderd: string[]; pending: { id: string; tot: string }[] } {
  const byId = new Map<string, number>();
  for (const { id, bonusPrice } of updates) {
    if (!/^\d+$/.test(id)) throw new Error(`ongeldig product-id "${id}"`);
    if (!Number.isFinite(bonusPrice) || bonusPrice <= 0) throw new Error(`ongeldige bonusprijs ${bonusPrice} voor product ${id}`);
    byId.set(id, bonusPrice);
  }
  const seen = new Set<string>();
  const verwijderd: string[] = [];
  const pending: { id: string; tot: string }[] = [];
  const lines = fileText.split("\n").map((line) => {
    const id = /"id": "(\d+)"/.exec(line)?.[1];
    if (!id) return line;
    const update = byId.get(id);
    const lopendTot = /"bonusGeldigTot": "(\d{4}-\d{2}-\d{2})"/.exec(line)?.[1];
    const lopendVanaf = /"bonusGeldigVanaf": "(\d{4}-\d{2}-\d{2})"/.exec(line)?.[1];
    if (update !== undefined) {
      seen.add(id);
      // Een bonus die vandaag nog geldt (ook tot en met de nieuwe begindatum of later) en een andere periode heeft,
      // overschrijven we niet: er is één bonus per product. Alleen dezelfde week mag vervangen worden.
      const zelfdeWeek = lopendVanaf === week.vanaf && lopendTot === week.tot;
      if (lopendTot !== undefined && lopendTot >= today && !zelfdeWeek) {
        pending.push({ id, tot: lopendTot });
        return line;
      }
      const price = Number(/"price": (\d+(?:\.\d+)?)/.exec(line)?.[1]);
      if (!(update < price)) throw new Error(`bonusprijs ${update} van product ${id} ligt niet onder de prijs ${price}`);
      const clean = line.replace(BONUS_FIELDS, "");
      return clean.replace(
        /("price": \d+(?:\.\d+)?)/,
        `$1, "bonusPrice": ${Number(update.toFixed(2))}, "bonusGeldigVanaf": "${week.vanaf}", "bonusGeldigTot": "${week.tot}"`,
      );
    }
    const tot = /"bonusGeldigTot": "(\d{4}-\d{2}-\d{2})"/.exec(line)?.[1];
    if (tot !== undefined && tot < today) {
      verwijderd.push(id);
      return line.replace(BONUS_FIELDS, "");
    }
    return line;
  });
  for (const id of byId.keys()) if (!seen.has(id)) throw new Error(`product ${id} staat niet in het bestand`);
  return { text: lines.join("\n"), verwijderd, pending };
}

export interface BonusImportPlan {
  matches: BonusMatch[];
  /** Matches die echt geschreven worden: alleen de geaccepteerde, zonder de wachtende. */
  geschreven: BonusMatch[];
  text: string;
  verwijderd: string[];
  /** Product-id's waarvan de lopende bonus blijft staan; de nieuwe week moet na `tot` opnieuw worden toegepast. */
  pending: { id: string; tot: string }[];
  producten: number;
}

/**
 * Hele --apply-logica zonder bestanden: gooit een Error bij een ongeldige --accept. Zonder geldige bonusweek (`week` null:
 * geen kop, meer dan één datumreeks) is niets schrijfbaar: zeker wordt twijfel en elke --accept wordt geweigerd met de reden.
 */
export function planBonusImport(
  fileText: string,
  week: BonusWeek | null,
  acties: BonusActie[],
  today: string,
  accepted: Set<string>,
  weekFout = "geen geldige bonusweek",
): BonusImportPlan {
  const snapshot = JSON.parse(fileText) as { producten: Record<string, { id: string; naam: string; size: number; price: number }[]> };
  const producten: MatchProduct[] = Object.entries(snapshot.producten).flatMap(([ingredient, list]) => list.map((p) => ({ ...p, ingredient })));
  if (week === null) {
    const matches = matchBonuses(acties, producten).map((m) =>
      m.status === "zeker" ? { ...m, status: "twijfel" as const, reden: `niet schrijfbaar: ${weekFout}` } : m,
    );
    if (accepted.size > 0) throw new Error(`--accept ${[...accepted].join(",")} geweigerd: ${weekFout}.`);
    return { matches, geschreven: [], text: fileText, verwijderd: [], pending: [], producten: producten.length };
  }
  // Elke actie hoort bij haar eigen weekkop; een actie van een andere (of onbekende) week schrijven we nooit onder deze week.
  const eigenWeek = acties.map((a) =>
    a.week?.vanaf === week.vanaf && a.week?.tot === week.tot ? a : { ...a, uitgesloten: a.uitgesloten ?? `hoort niet bij de bonusweek ${week.vanaf} t/m ${week.tot}` },
  );
  const matches = matchBonuses(eigenWeek, producten);
  for (const id of accepted) {
    const m = matches.find((x) => x.product.id === id);
    if (!m || (m.status !== "zeker" && m.status !== "twijfel")) throw new Error(`--accept ${id}: geen aanbevolen (zeker) of twijfelgeval met dat id.`);
    const blocker = acceptBlocker(m.actie, m.product);
    if (blocker !== undefined) throw new Error(`--accept ${id}: ${blocker}.`);
    if (m.bonusPrice === undefined) throw new Error(`--accept ${id}: er is geen bonusprijs uit te rekenen voor dit geval.`);
    // De verpakking moet precies één product aanwijzen; anders weten we niet voor welk product de actie geldt.
    // Een "Alle <merk> <bereik>"-actie geldt juist voor elk product binnen het bereik.
    if (!matchName(m.actie, m.product).bereik) {
      const kandidaten = producten.filter((q) => matchName(m.actie, q).level !== "geen" && acceptBlocker(m.actie, q) === undefined);
      if (kandidaten.length !== 1) {
        throw new Error(`--accept ${id}: de verpakking wijst niet precies één product aan (${kandidaten.map((q) => q.id).join(", ")}).`);
      }
    }
  }
  // Nooit automatisch: alleen de id's die de eigenaar met --accept noemt worden geschreven. "zeker" betekent "aanbevolen".
  const chosen = matches.filter((m) => accepted.has(m.product.id) && m.bonusPrice !== undefined);
  const { text, verwijderd, pending } = applyBonuses(fileText, chosen.map((m) => ({ id: m.product.id, bonusPrice: m.bonusPrice! })), week, today);
  const wacht = new Set(pending.map((p) => p.id));
  return { matches, geschreven: chosen.filter((m) => !wacht.has(m.product.id)), text, verwijderd, pending, producten: producten.length };
}

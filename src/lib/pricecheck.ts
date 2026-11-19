import { daysBetween } from "./algorithm/dates";
import { MAX_SNAPSHOT_AGE_DAYS, UNKNOWN_SEEN } from "./snapshot";

/** Een product uit data/producten.json, voor zover de prijscontrole het nodig heeft. */
export interface SnapshotProduct {
  id: string;
  naam: string;
  price: number;
}

export interface ParsedPage {
  /** Prijs zoals de productpagina hem toont, in euro. Bij een lopende actie is dat de actieprijs. */
  price: number;
  /** De gewone prijs die bij een lopende actie doorgestreept staat; anders null. */
  normalPrice: number | null;
  /** Inhoud zoals AH die noemt, bijvoorbeeld "500 g" of "per stuk". */
  size: string | null;
  name: string;
  /** Tekst van een actie (bonus) als de pagina er een noemt; null als er geen is. */
  actie: string | null;
  /** De actie begint pas later (bijvoorbeeld "Vanaf maandag"): de getoonde prijs is dan nog de gewone. */
  beginntLater: boolean;
  /** Hoe lang de actie loopt volgens de pagina ("Vandaag", "t/m zondag"); anders null. */
  loopt: string | null;
  /** Er staan twee prijzen in het productblok (actie + doorgestreept): welke de gewone is, bepaalt een mens. */
  tweePrijzen?: boolean;
  /** Het productblok is niet eenduidig (tekst na de prijs, eenheidsprijs past niet): niets automatisch overnemen. */
  onzeker?: boolean;
  /** De getoonde prijs past bij de eenheidsprijs (per kg/liter) op de pagina: dan is het zeker de gewone prijs. */
  eenheidsprijsKlopt?: boolean;
}

const PRICE = /(?<![\d.,])(\d{1,3}) \. (\d{2})(?!\d)/;
/** Een bedrag direct na "voor" of "voor €" is het totaal van een actie, nooit de productprijs. */
const ACTIE_BEDRAG_VOOR = /\bvoor[^\p{L}\d]*$/iu;
const SIZE = /^\s*(per stuk|\d+(?:,\d+)? ?(?:kg|g|ml|cl|l|stuks|stuk))(?![a-z])/i;
const NORMAL_PRICE = /^\s*(\d+\.\d{2})(?=\s)/;
/** Meer-stuks-actie in de gewone schrijfwijze ("2 voor 1.99"): alleen die vertrouwen we (met eenheidsprijs). */
const MEERVOUD_ACTIE = /\b(?:\d+ voor [\d.,]+|\d+e halve prijs|\d\+\d gratis)\b/i;
/** Elke schrijfwijze van een meer-stuks-actie ("2 voor: € 1,99", "2 voor 2", "2 voor € 3,-"): afwijkend = een mens kijkt. */
const MEERVOUD_ELK = /\b(?:\d+ voor\b|\d+e halve prijs|\d\+\d gratis)/i;
/** Bedragen in een actietekst ("voor 1.99", "voor: € 1,99"): dat zijn actietotalen, nooit de gewone prijs. */
const ACTIE_BEDRAG = /voor[^\p{L}\d]*(\d+[.,]\d{2})/giu;
const LOOPT = /\b(?:Vandaag|Morgen|t\/m \p{L}+|Nog \d+ dagen?)\b/u;
const ACTIE_PATTERNS = [
  /\bvoor [\d.]+/i,
  /\b\d+ voor [\d.,]+/i,
  /\b\d+ voor\b/i,
  /\b\d+e halve prijs/i,
  /\b\d\+\d gratis/i,
  /\b\d+% korting/i,
  /\bbonus\b/i,
  /\bkorting\b/i,
  /\bNormale prijs\b/i,
  /\bVanaf (?:maandag|dinsdag|woensdag|donderdag|vrijdag|zaterdag|zondag)\b/i,
];
const LATER = /\bVanaf (?:maandag|dinsdag|woensdag|donderdag|vrijdag|zaterdag|zondag)\b/i;

const BLOCK_START = "Alles van ";
const SIZE_TOKEN = String.raw`(?:per stuk|\d+(?:,\d+)? ?(?:kg|g|ml|cl|l|stuks|stuk))`;
/** Inhoud (of stuks) vlak voor de prijs: alleen in het nieuwe formaat staat de naam met inhoud vóór de prijs. */
const SIZE_BEFORE_PRICE = new RegExp(String.raw`(?:^| )${SIZE_TOKEN}(?: Prijs per | Normale prijs per |$)`, "i");
const TRAILING_SIZES = new RegExp(String.raw`(?: ${SIZE_TOKEN})+$`, "i");
const SIZE_LAST = new RegExp(String.raw`(${SIZE_TOKEN})$`, "i");
const UNIT_PRICE =
  /\s*(Normale prijs|Prijs) per (KG|LT) € ([\d.,]+)(?: (Vandaag|Morgen|t\/m \p{L}+|Nog \d+ dagen?|Vanaf \p{L}+))?$/u;
const BLOCK_END = /\b(?:Voeg toe|Kies alternatief|Kies je|Anderen kochten ook|Niet leverbaar)\b/;
const PRICE_TOLERANCE = 0.05;

/** Eenheidsprijs (per kg of liter, "8,45") maal de inhoud van de verpakking; null als we de inhoud niet kunnen omrekenen. */
function unitPriceTimesSize(unitPrice: string, size: string | null, per: string): number | null {
  const m = /^(\d+(?:,\d+)?) ?(kg|g|ml|cl|l)$/i.exec(size ?? "");
  if (!m) return null;
  // Een prijs per kilo past alleen bij gewicht, een prijs per liter alleen bij inhoud.
  if ((per.toUpperCase() === "KG") !== /^k?g$/i.test(m[2])) return null;
  const amount = Number(m[1].replace(",", "."));
  const factor = { kg: 1, g: 0.001, l: 1, ml: 0.001, cl: 0.01 }[m[2].toLowerCase() as "kg"];
  return Number(unitPrice.replace(",", ".")) * amount * factor;
}
const NEXT_PRICE = /^(?: los)?\s+(\d{1,3}) \. (\d{2})(?!\d)/;

const isActie = (text: string) => ACTIE_PATTERNS.some((pattern) => pattern.test(text));

/** Haalt het dubbele merk weg ("AH Biologisch AH Biologisch Spaghetti") en vindt een actietekst tussen de twee. */
function splitBrand(head: string): { name: string; actie: string | null } {
  const words = head.split(" ");
  for (let k = 1; k < words.length; k++) {
    const brand = words.slice(0, k).join(" ");
    const rest = words.slice(k).join(" ");
    if (rest.startsWith(`${brand} `)) return { name: rest, actie: null };
    const at = rest.indexOf(` ${brand} `);
    if (at > 0 && isActie(rest.slice(0, at))) return { name: rest.slice(at + 1), actie: rest.slice(0, at) };
  }
  return { name: head, actie: null };
}

/**
 * Nieuw formaat van ah.nl: "Alles van <merk> [actie] <merk> <naam> <inhoud> [Prijs per KG € x,xx] <euro> . <cent> [los]".
 * Alleen het productblok telt; navigatietekst ("Bonus", "Mijn Bonus Box") en de rest van de pagina blijven buiten beeld.
 */
function parseNewFormat(raw: string): ParsedPage | null | "oud" {
  const start = raw.indexOf(BLOCK_START);
  if (start < 0) return "oud";
  const rest = raw.slice(start + BLOCK_START.length);
  // Na deze woorden begint de rest van de pagina (knoppen, uitverkocht, andere producten): daar zoeken we niet meer.
  const end = BLOCK_END.exec(rest)?.index ?? rest.length;
  const block = rest.slice(0, end);
  const match = PRICE.exec(block);
  if (!match) {
    // Navigatie kan het eerste blok afbreken; een later productblok lezen we dan, maar nooit automatisch.
    const next = raw.indexOf(BLOCK_START, start + BLOCK_START.length);
    const later = next >= 0 ? parseNewFormat(raw.slice(next)) : null;
    const found = later === "oud" ? parseOldFormat(raw.slice(next)) : later;
    return found ? { ...found, actie: found.actie ?? "onduidelijk productblok", onzeker: true } : null;
  }
  let head = block.slice(0, match.index).trim();
  if (ACTIE_BEDRAG_VOOR.test(head)) return null;
  // Nog een "Alles van" vóór de prijs (navigatie, actietekst): naam vanaf de laatste lezen, maar niets automatisch overnemen.
  const inner = head.lastIndexOf(BLOCK_START);
  const meerdereBlokken = inner >= 0;
  if (meerdereBlokken) head = head.slice(inner + BLOCK_START.length).trim();
  if (!SIZE_BEFORE_PRICE.test(head)) {
    // Oud formaat: de inhoud (of een doorgestreepte prijs) volgt direct na de prijs. Anders kunnen we dit blok niet lezen.
    const after = block.slice(match.index + match[0].length);
    return SIZE.test(after) || NORMAL_PRICE.test(after) ? "oud" : null;
  }

  const first = Number(`${match[1]}.${match[2]}`);
  const secondMatch = NEXT_PRICE.exec(block.slice(match.index + match[0].length));
  const second = secondMatch ? Number(`${secondMatch[1]}.${secondMatch[2]}`) : null;
  // Na de prijs(zen) hoort in het blok niets meer te staan behalve "los"; anders weten we niet wat de prijs is.
  const tail = block.slice(match.index + match[0].length + (secondMatch ? secondMatch[0].length : 0)).trim();
  const trailingText = tail !== "" && tail !== "los";

  const later = LATER.test(head);
  const unit = UNIT_PRICE.exec(head);
  if (unit) head = head.slice(0, unit.index).trim();
  const { name: fullName, actie: brandActie } = splitBrand(head);
  const size = SIZE_LAST.exec(fullName)?.[1] ?? null;
  const name = fullName.replace(TRAILING_SIZES, "").trim();

  // Bij twee prijzen is de gewone prijs de prijs die bij de eenheidsprijs past; past geen van beide, dan weten we het niet.
  let price = first;
  let normalPrice: number | null = null;
  if (second !== null) {
    const expected = unit?.[1] === "Normale prijs" ? unitPriceTimesSize(unit[3], size, unit[2]) : null;
    if (expected !== null && Math.abs(expected - second) <= PRICE_TOLERANCE) normalPrice = second;
    else if (expected !== null && Math.abs(expected - first) <= PRICE_TOLERANCE) [price, normalPrice] = [second, first];
  }

  const laterText = /Vanaf \p{L}+/u.exec(head + " " + (unit?.[4] ?? ""))?.[0];
  const twoPrices = second !== null;
  // Eén prijs naast "Normale prijs per": die prijs moet bij de eenheidsprijs passen, anders is het een actieprijs.
  const normalUnit = unit?.[1] === "Normale prijs" && !twoPrices ? unitPriceTimesSize(unit[3], size, unit[2]) : null;
  const measurable = /^\d+(?:,\d+)? ?(?:kg|g|ml|cl|l)$/i.test(size ?? "");
  const wrongUnit = unit?.[1] === "Normale prijs" && !twoPrices && measurable && normalUnit === null;
  const unitMismatch = wrongUnit || (normalUnit !== null && Math.abs(normalUnit - first) > PRICE_TOLERANCE);
  const unsure = twoPrices || trailingText || unitMismatch || meerdereBlokken;
  // Alleen "Normale prijs per" met een passende eenheid bevestigt dat de getoonde prijs de gewone prijs is.
  const unitOk = normalUnit !== null && !unitMismatch;
  const actie = brandActie ?? (unit?.[1] === "Normale prijs" ? "Normale prijs" : null) ?? (later ? (laterText ?? "Vanaf") : null) ?? (twoPrices ? "twee prijzen op de pagina" : null) ?? (unsure ? "onduidelijk productblok" : null);
  const loopt = unit?.[4] && !LATER.test(unit[4]) ? unit[4] : null;
  return { price, normalPrice, size, name, actie, beginntLater: later, loopt, ...(twoPrices && { tweePrijzen: true }), ...(unsure && { onzeker: true }), ...(unitOk && { eenheidsprijsKlopt: true }) };
}

/** Leest de ruwe tekst bovenaan een AH-productpagina. Null als er geen prijs in staat. */
export function parseAhRaw(raw: string): ParsedPage | null {
  const modern = parseNewFormat(raw);
  return modern === "oud" ? parseOldFormat(raw) : modern;
}

/** Oud formaat van ah.nl: "<prijs> [gewone prijs] <inhoud> <naam> ...". */
function parseOldFormat(raw: string): ParsedPage | null {
  // Oud formaat: alleen vanaf het productblok lezen, nooit een prijs uit navigatie ervoor.
  const start = raw.indexOf(BLOCK_START);
  const text = start >= 0 ? raw.slice(start) : raw;
  const match = PRICE.exec(text);
  if (!match) return null;
  if (ACTIE_BEDRAG_VOOR.test(text.slice(0, match.index))) return null;
  // Nog een "Alles van" vóór de prijs, of al een prijs vóór het productblok: dan weten we niet zeker welk blok klopt.
  const meerdereBlokken =
    start >= 0 && (text.lastIndexOf(BLOCK_START, match.index) > 0 || PRICE.test(raw.slice(0, start)));

  const price = Number(`${match[1]}.${match[2]}`);
  let rest = text.slice(match.index + match[0].length);
  const normal = NORMAL_PRICE.exec(rest);
  if (normal) rest = rest.slice(normal[0].length);
  const sizeMatch = SIZE.exec(rest);
  const size = sizeMatch ? sizeMatch[1] : null;

  let afterSize = sizeMatch ? rest.slice(sizeMatch[0].length).trim() : rest.trim();
  let end = afterSize.length;
  for (const stop of [size ? ` ${size}` : null, " · "]) {
    const at = stop ? afterSize.indexOf(stop) : -1;
    if (at >= 0) end = Math.min(end, at);
  }
  afterSize = afterSize.slice(0, end).trim();

  // Acties zoeken we in de hele tekst: een actie vóór "Alles van" mag niet uit beeld raken.
  const found = ACTIE_PATTERNS.map((pattern) => pattern.exec(raw)?.[0]).filter((hit): hit is string => !!hit);
  if (meerdereBlokken) found.push("onduidelijk productblok");
  return {
    price,
    normalPrice: normal ? Number(normal[1]) : null,
    size,
    name: afterSize,
    actie: found.length > 0 ? found.join(", ") : null,
    beginntLater: LATER.test(raw),
    loopt: LOOPT.exec(raw)?.[0] ?? null,
    ...(meerdereBlokken && { onzeker: true }),
  };
}

export type CheckStatus = "ok" | "prijs" | "controle" | "naam" | "actie" | "leeg";

export interface CheckResult {
  id: string;
  status: CheckStatus;
  oud?: number;
  nieuw?: number;
  nieuweNaam?: string;
  actie?: string;
  /** De prijs tijdens een lopende actie. */
  actiePrijs?: number;
  /** Bij een actie: weten we zeker welke prijs de gewone prijs is (doorgestreept, of een actie die de prijs per stuk niet verandert)? */
  betrouwbaar?: boolean;
  loopt?: string;
  /** Meer-stuks-actie zonder bevestigende eenheidsprijs (altijd bij stuks): een gelijke prijs bevestigen, een wijziging niet overnemen. */
  geenAutoWijziging?: boolean;
}

/** Zo veel mag een prijs ineens veranderen voordat we hem niet meer automatisch overnemen. */
export const MAX_AUTO_PRICE_CHANGE = 0.4;

function normalize(name: string): string {
  return name
    .toLowerCase()
    .replace(/\([^)]*\)/g, " ")
    .replace(/\b\d+(?:,\d+)? ?(?:kg|g|ml|cl|l|stuks|stuk)\b/g, " ")
    .replace(/\bper stuk\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Vergelijkt wat de productpagina toont met onze snapshot. Alleen "prijs" is veilig om automatisch over te nemen;
 * al het andere (andere naam, actie, grote sprong, onleesbare pagina) vraagt een mens.
 */
export function compareToSnapshot(snapshot: SnapshotProduct, parsed: ParsedPage | null): CheckResult {
  if (!parsed) return { id: snapshot.id, status: "leeg" };

  if (normalize(parsed.name) !== normalize(snapshot.naam)) {
    return { id: snapshot.id, status: "naam", oud: snapshot.price, nieuw: parsed.price, nieuweNaam: parsed.name };
  }
  // Bij een lopende actie staat de gewone prijs doorgestreept op de pagina; die vergelijken we met onze snapshot.
  const normal = parsed.normalPrice ?? parsed.price;
  if (parsed.actie) {
    // Een meer-stuks-actie zegt niets zeker over de gewone prijs, tenzij de eenheidsprijs hem bevestigt (bij stuks kan dat niet).
    const alleenMeervoud = MEERVOUD_ELK.test(parsed.actie);
    // Is de "gewone" prijs gelijk aan een actiebedrag, of zijn er twee bedragen bij een meer-stuks-actie zonder
    // bevestigende eenheidsprijs, dan weten we niet welke de gewone prijs is (FBB-94).
    const isActieBedrag = [...parsed.actie.matchAll(ACTIE_BEDRAG)].some((m) => Math.abs(Number(m[1].replace(",", ".")) - normal) < 0.005);
    const tweeBedragenBijMeervoud = alleenMeervoud && parsed.normalPrice !== null && !parsed.eenheidsprijsKlopt;
    return {
      id: snapshot.id,
      status: "actie",
      oud: snapshot.price,
      nieuw: normal,
      actie: parsed.actie,
      betrouwbaar: !parsed.tweePrijzen && !parsed.onzeker && (parsed.normalPrice !== null || MEERVOUD_ACTIE.test(parsed.actie)) && !isActieBedrag && !tweeBedragenBijMeervoud,
      ...(parsed.normalPrice !== null && { actiePrijs: parsed.price }),
      ...(parsed.loopt && { loopt: parsed.loopt }),
      ...(alleenMeervoud && !parsed.eenheidsprijsKlopt && { geenAutoWijziging: true }),
    };
  }
  if (normal === snapshot.price) return { id: snapshot.id, status: "ok" };

  const change = Math.abs(normal - snapshot.price) / snapshot.price;
  return {
    id: snapshot.id,
    status: change > MAX_AUTO_PRICE_CHANGE ? "controle" : "prijs",
    oud: snapshot.price,
    nieuw: normal,
  };
}

/**
 * De nieuwe gewone prijs als die veilig automatisch mag worden overgenomen, anders null.
 * Veilig is: een gewone wijziging, of een wijziging terwijl er een actie loopt waarvan we de gewone prijs zeker weten.
 */
export function updatablePrice(result: CheckResult): number | null {
  if (result.nieuw === undefined || result.oud === undefined || result.nieuw === result.oud) return null;
  if (result.status === "prijs") return result.nieuw;
  if (result.status !== "actie" || !result.betrouwbaar || result.geenAutoWijziging) return null;
  return Math.abs(result.nieuw - result.oud) / result.oud > MAX_AUTO_PRICE_CHANGE ? null : result.nieuw;
}

/** Zet nieuwe prijzen in de tekst van producten.json; verder blijft de opmaak van het bestand ongemoeid. */
export function applyPriceUpdates(fileText: string, updates: Record<string, number>): string {
  let text = fileText;
  for (const [id, price] of Object.entries(updates)) {
    if (!Number.isFinite(price) || price <= 0) throw new Error(`ongeldige prijs ${price} voor product ${id}`);
    if (!/^\d+$/.test(id)) throw new Error(`ongeldig product-id "${id}"`);
    const pattern = new RegExp(`("id": "${id}",[^\\n]*?"price": )(\\d+(?:\\.\\d+)?)`);
    if (!pattern.test(text)) throw new Error(`product ${id} staat niet in het bestand`);
    text = text.replace(pattern, `$1${Number(price.toFixed(2))}`);
  }
  return text;
}

/** Zet `gezien` (de uitleesdatum) van de genoemde producten op `date`; andere producten blijven ongemoeid. */
export function applySeenDates(fileText: string, ids: string[], date: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error(`ongeldige datum "${date}"`);
  let text = fileText;
  for (const id of ids) {
    if (!/^\d+$/.test(id)) throw new Error(`ongeldig product-id "${id}"`);
    const existing = new RegExp(`("id": "${id}",[^\\n]*?"gezien": ")\\d{4}-\\d{2}-\\d{2}(")`);
    if (existing.test(text)) {
      text = text.replace(existing, `$1${date}$2`);
      continue;
    }
    // Een product zonder gezien (nog nooit uitgelezen): veld toevoegen aan het einde van dezelfde regel.
    const line = new RegExp(`^(.*"id": "${id}",[^\\n]*?) \\}(,?)$`, "m");
    if (!line.test(text)) throw new Error(`product ${id} staat niet in het bestand`);
    text = text.replace(line, `$1, "gezien": "${date}" }$2`);
  }
  return text;
}

/**
 * Of de prijs van dit product in het bestand na deze controle klopt: onveranderd, automatisch bijgewerkt, of een actie
 * waarvan de gewone prijs zeker is. Alleen dan mag `gezien` naar vandaag; bij een andere naam, een grote sprong,
 * een onleesbare pagina of een onzekere actie moet een mens kijken en blijft de oude datum staan.
 */
export function isVerified(result: CheckResult): boolean {
  if (result.status === "ok" || result.status === "prijs") return true;
  return result.status === "actie" && (updatablePrice(result) !== null || (result.betrouwbaar === true && result.nieuw === result.oud));
}

/**
 * Wat `--apply` met producten.json doet: nieuwe gewone prijzen overnemen en `gezien` op `today` zetten voor elk
 * geverifieerd product dat in de invoer stond (ook als de prijs gelijk bleef). Producten die niet in de invoer
 * stonden, houden hun datum.
 */
export function applyCheck(
  fileText: string,
  results: CheckResult[],
  today: string,
): { text: string; prices: Record<string, number>; seen: string[] } {
  const prices = Object.fromEntries(
    results.flatMap((r) => {
      const price = updatablePrice(r);
      return price === null ? [] : [[r.id, price] as const];
    }),
  );
  const seen = results.filter(isVerified).map((r) => r.id);
  return { text: applySeenDates(applyPriceUpdates(fileText, prices), seen, today), prices, seen };
}

export interface StatsProduct {
  id: string;
  ingredient: string;
  naam: string;
  /** Ontbreekt bij een product dat nog nooit is uitgelezen; dat telt als oud. */
  gezien?: string;
}

export interface PriceStats {
  rows: { id: string; ingredient: string; naam: string; gezien: string; ageDays: number }[];
  /** Aantal hoofdproducten (eerste product per ingrediënt) en hoeveel daarvan jonger dan 7 dagen zijn. */
  mainProducts: number;
  mainFresh: number;
  /** Aandeel verse hoofdproducten, gewogen naar hoe vaak het ingrediënt in de recepten voorkomt (0 tot 1). */
  weightedFreshShare: number;
}

/** Per product de leeftijd in dagen, en hoe vers de hoofdproducten zijn naar gewicht van gebruik in de recepten. */
export function priceStats(
  products: StatsProduct[],
  recipes: { ingredienten: { id: string }[] }[],
  today: string,
): PriceStats {
  const rows = products.map((p) => {
    const gezien = p.gezien ?? UNKNOWN_SEEN;
    return { ...p, gezien, ageDays: Math.max(0, daysBetween(gezien, today)) };
  });
  const uses = new Map<string, number>();
  for (const recipe of recipes) for (const line of recipe.ingredienten) uses.set(line.id, (uses.get(line.id) ?? 0) + 1);

  const main = new Map<string, (typeof rows)[number]>();
  for (const row of rows) if (!main.has(row.ingredient)) main.set(row.ingredient, row);

  let total = 0;
  let fresh = 0;
  let mainFresh = 0;
  for (const [ingredient, row] of main) {
    const weight = uses.get(ingredient) ?? 0;
    total += weight;
    if (row.ageDays < MAX_SNAPSHOT_AGE_DAYS) {
      fresh += weight;
      mainFresh += 1;
    }
  }
  return { rows, mainProducts: main.size, mainFresh, weightedFreshShare: total === 0 ? 0 : fresh / total };
}

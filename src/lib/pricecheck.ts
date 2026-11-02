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
}

const PRICE = /(?<![\d.,])(\d{1,3}) \. (\d{2})(?!\d)/;
const SIZE = /^\s*(per stuk|\d+(?:,\d+)? ?(?:kg|g|ml|cl|l|stuks|stuk))(?![a-z])/i;
const NORMAL_PRICE = /^\s*(\d+\.\d{2})(?=\s)/;
const MEERVOUD_ACTIE = /\b(?:\d+ voor [\d.,]+|\d+e halve prijs|\d\+\d gratis)\b/i;
const LOOPT = /\b(?:Vandaag|Morgen|t\/m \p{L}+|Nog \d+ dagen?)\b/u;
const ACTIE_PATTERNS = [
  /\bvoor [\d.]+/i,
  /\b\d+ voor [\d.,]+/i,
  /\b\d+e halve prijs/i,
  /\b\d\+\d gratis/i,
  /\b\d+% korting/i,
  /\bbonus\b/i,
  /\bkorting\b/i,
  /\bNormale prijs\b/i,
  /\bVanaf (?:maandag|dinsdag|woensdag|donderdag|vrijdag|zaterdag|zondag)\b/i,
];
const LATER = /\bVanaf (?:maandag|dinsdag|woensdag|donderdag|vrijdag|zaterdag|zondag)\b/i;

/** Leest de ruwe tekst bovenaan een AH-productpagina. Null als er geen prijs in staat. */
export function parseAhRaw(raw: string): ParsedPage | null {
  const match = PRICE.exec(raw);
  if (!match) return null;

  const price = Number(`${match[1]}.${match[2]}`);
  let rest = raw.slice(match.index + match[0].length);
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

  const found = ACTIE_PATTERNS.map((pattern) => pattern.exec(raw)?.[0]).filter((text): text is string => !!text);
  return {
    price,
    normalPrice: normal ? Number(normal[1]) : null,
    size,
    name: afterSize,
    actie: found.length > 0 ? found.join(", ") : null,
    beginntLater: LATER.test(raw),
    loopt: LOOPT.exec(raw)?.[0] ?? null,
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
    return {
      id: snapshot.id,
      status: "actie",
      oud: snapshot.price,
      nieuw: normal,
      actie: parsed.actie,
      betrouwbaar: parsed.normalPrice !== null || MEERVOUD_ACTIE.test(parsed.actie),
      ...(parsed.normalPrice !== null && { actiePrijs: parsed.price }),
      ...(parsed.loopt && { loopt: parsed.loopt }),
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
  if (result.status !== "actie" || !result.betrouwbaar) return null;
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

/** Zet de snapshotdatum in _meta van producten.json om. */
export function setSnapshotDate(fileText: string, date: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error(`ongeldige datum "${date}"`);
  const pattern = /("datum": ")\d{4}-\d{2}-\d{2}(")/;
  if (!pattern.test(fileText)) throw new Error("geen datum gevonden in _meta");
  return fileText.replace(pattern, `$1${date}$2`);
}

/**
 * De snapshotdatum mag pas naar vandaag als elk product is gelezen en niets nog op een mens wacht:
 * die datum belooft dat alle prijzen op die dag zijn gecontroleerd.
 */
export function canBumpDate(results: CheckResult[], expectedCount: number): boolean {
  if (results.length !== expectedCount) return false;
  return results.every((r) => {
    if (r.status === "ok" || r.status === "prijs") return true;
    // Een actie is pas gecontroleerd als de gewone prijs zeker is en is overgenomen, of onveranderd bleek.
    return r.status === "actie" && (updatablePrice(r) !== null || r.nieuw === r.oud);
  });
}

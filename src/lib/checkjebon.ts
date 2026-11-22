/**
 * Checkjebon als SIGNAAL voor de AH-prijscontrole (FBB-113).
 *
 * De gepubliceerde Checkjebon-export (github.com/supermarkt/checkjebon, data/supermarkets.json) zegt welke
 * AH-prijzen mogelijk veranderd zijn. We gebruiken hem alleen om te bepalen welke producten we eerst op ah.nl
 * controleren. Hij wordt NOOIT een prijs voor de gebruiker, geen `gezien`-datum en geen bonus: de export heeft
 * geen controledatum per product en de verpakking kan afwijken van wat wij rekenen. Deze module schrijft niets.
 */

/** Eén product uit de Checkjebon-export: naam, link (bevat het AH-id), prijs en verpakking. */
export interface CheckjebonRecord {
  n: string;
  l: string;
  p: number;
  s: string;
}

/** Eén product uit onze catalogus (data/producten.json), ontdubbeld op id. */
export interface CatalogProduct {
  id: string;
  naam: string;
  /** In de eenheid van het ingrediënt (g, ml, stuk, teen ...), niet altijd de verpakking. */
  size: number;
  price: number;
  gezien?: string;
  ingredienten: string[];
  /** Eenheid van `size` volgens ingredienten.json; undefined bij onbekend of tegenstrijdig. */
  eenheid?: string;
}

export type MatchStatus = "exact" | "verpakking-onzeker" | "ontbreekt" | "dubbel";

export interface CheckjebonMatch {
  id: string;
  product: CatalogProduct;
  status: MatchStatus;
  /** Prijs volgens Checkjebon: alleen ter informatie, nooit overnemen. */
  signaalPrijs?: number;
  signaalVerpakking?: string;
  /** Relatieve afwijking t.o.v. onze prijs; alleen bij een exacte match. */
  afwijking?: number;
}

export interface Package {
  amount: number;
  unit: "g" | "ml" | "stuk";
}

const PACKAGE = /^(\d+(?:,\d+)?) ?(kg|g|ml|cl|l|stuks|stuk)$/i;

/** Leest een eenduidige verpakking ("500 g", "0,75 l", "per stuk", "4 stuks"); null bij ca., multipack, bereik of onbekend. */
export function parsePackage(text: string): Package | null {
  const t = text.trim().toLowerCase();
  if (t === "per stuk") return { amount: 1, unit: "stuk" };
  const m = PACKAGE.exec(t);
  if (!m) return null;
  const n = Number(m[1].replace(",", "."));
  switch (m[2]) {
    case "kg":
      return { amount: n * 1000, unit: "g" };
    case "g":
      return { amount: n, unit: "g" };
    case "l":
      return { amount: n * 1000, unit: "ml" };
    case "cl":
      return { amount: n * 10, unit: "ml" };
    case "ml":
      return { amount: n, unit: "ml" };
    default:
      return { amount: n, unit: "stuk" };
  }
}

const NAME_PACKAGE = /\b(\d+(?:,\d+)? ?(?:kg|g|ml|cl|l|stuks|stuk))\b/i;

/** Multipack ("2 x 75 g", "2x75g") of bereik ("450-550 g") in een naam: geen eenduidige verpakking. */
const MULTI_OR_RANGE = /\d\s*[x×]\s*\d|\d\s*[-–—]\s*\d|\d\s*tot\s*\d|\d+\s*-?\s*pack\b|\bmultipack\b/i;

/** Verpakking van ons product: uit de naam als die erin staat, anders `size` in de eenheid van het ingrediënt. */
function ourPackage(product: CatalogProduct): Package | null {
  // Alleen g, ml en stuk zijn verpakkingseenheden; teen, blik, zakje of onbekend zijn rekeneenheden.
  const eenheid = product.eenheid;
  if (eenheid !== "g" && eenheid !== "ml" && eenheid !== "stuk") return null;
  if (/\bca\.?\s/i.test(product.naam) || MULTI_OR_RANGE.test(product.naam)) return null;
  const inName = NAME_PACKAGE.exec(product.naam);
  if (!inName) return { amount: product.size, unit: eenheid };
  const fromName = parsePackage(inName[1]);
  // Een inhoud in de naam moet dezelfde eenheid hebben als het ingrediënt.
  return fromName && fromName.unit === eenheid ? fromName : null;
}

const AH_ID = /^wi(\d+)\//;

/** Koppelt elk catalogusproduct aan Checkjebon op AH-id en controleert of de verpakking dezelfde is. */
export function matchCheckjebon(catalog: CatalogProduct[], records: CheckjebonRecord[]): CheckjebonMatch[] {
  const byId = new Map<string, CheckjebonRecord[]>();
  for (const r of records) {
    const id = AH_ID.exec(r.l ?? "")?.[1];
    if (id) byId.set(id, [...(byId.get(id) ?? []), r]);
  }
  return catalog.map((product): CheckjebonMatch => {
    const hits = byId.get(product.id) ?? [];
    if (hits.length === 0) return { id: product.id, product, status: "ontbreekt" };
    if (hits.length > 1) return { id: product.id, product, status: "dubbel" };
    const [r] = hits;
    const theirs = parsePackage(r.s);
    const ours = theirs ? ourPackage(product) : null;
    const same = !!theirs && !!ours && ours.unit === theirs.unit && Math.abs(ours.amount - theirs.amount) < 1e-6;
    if (!same) return { id: product.id, product, status: "verpakking-onzeker", signaalPrijs: r.p, signaalVerpakking: r.s };
    return {
      id: product.id,
      product,
      status: "exact",
      signaalPrijs: r.p,
      signaalVerpakking: r.s,
      afwijking: Math.abs(r.p - product.price) / product.price,
    };
  });
}

export type CheckReden = "prijsafwijking" | "verpakking onzeker" | "ontbreekt in Checkjebon" | "dubbel in Checkjebon" | "geen afwijking";

export interface CheckOrderRow {
  id: string;
  naam: string;
  reden: CheckReden;
  onzePrijs: number;
  signaalPrijs?: number;
  signaalVerpakking?: string;
  afwijking?: number;
  /** Verschil in euro tussen signaal en onze prijs (absoluut). */
  verschil?: number;
  gezien?: string;
}

/** Kleiner dan een cent telt niet als afwijking (afronding). */
const MIN_EURO = 0.01;

const REDEN: Record<Exclude<MatchStatus, "exact">, CheckReden> = {
  "verpakking-onzeker": "verpakking onzeker",
  ontbreekt: "ontbreekt in Checkjebon",
  dubbel: "dubbel in Checkjebon",
};

/**
 * Volgorde voor de handmatige AH-controle:
 * 1. exacte match met prijsafwijking (grootste eerst),
 * 2. onzekere verpakking, ontbrekend of dubbel (oudste `gezien` eerst),
 * 3. exacte match zonder afwijking (oudste `gezien` eerst). Niets valt weg.
 */
export function buildCheckOrder(matches: CheckjebonMatch[]): CheckOrderRow[] {
  const byAge = (a: CheckOrderRow, b: CheckOrderRow) => (a.gezien ?? "").localeCompare(b.gezien ?? "");
  const rows = matches.map((m): CheckOrderRow & { groep: number } => {
    const base = {
      id: m.id,
      naam: m.product.naam,
      onzePrijs: m.product.price,
      signaalPrijs: m.signaalPrijs,
      signaalVerpakking: m.signaalVerpakking,
      gezien: m.product.gezien,
    };
    if (m.status !== "exact") return { ...base, reden: REDEN[m.status], groep: 2 };
    const verschil = Math.abs((m.signaalPrijs ?? m.product.price) - m.product.price);
    return verschil >= MIN_EURO - 1e-9
      ? { ...base, reden: "prijsafwijking", afwijking: m.afwijking, verschil, groep: 1 }
      : { ...base, reden: "geen afwijking", groep: 3 };
  });
  return rows
    .sort((a, b) => a.groep - b.groep || (a.groep === 1 ? (b.verschil ?? 0) - (a.verschil ?? 0) : byAge(a, b)))
    .map((r) => {
      const { groep, ...row } = r;
      void groep;
      return row;
    });
}

/**
 * Ontdubbelt de catalogus (een product kan bij meerdere ingrediënten staan) en neemt de eenheid van `size`
 * uit ingredienten.json. Tegenstrijdige of onbekende eenheden worden undefined (dan is de verpakking onzeker).
 */
export function catalogFromProducten(
  data: { producten: Record<string, Array<Omit<CatalogProduct, "ingredienten" | "eenheid">>> },
  ingredienten: Record<string, { eenheid?: string }>,
): CatalogProduct[] {
  const byId = new Map<string, CatalogProduct & { eenheden: Set<string | undefined> }>();
  for (const [ingredient, list] of Object.entries(data.producten)) {
    const eenheid = ingredienten[ingredient]?.eenheid;
    for (const p of list) {
      const known = byId.get(p.id);
      if (known) {
        known.ingredienten.push(ingredient);
        known.eenheden.add(eenheid);
      } else {
        byId.set(p.id, { id: p.id, naam: p.naam, size: p.size, price: p.price, gezien: p.gezien, ingredienten: [ingredient], eenheden: new Set([eenheid]) });
      }
    }
  }
  return [...byId.values()].map(({ eenheden, ...p }) => ({ ...p, eenheid: eenheden.size === 1 ? [...eenheden][0] : undefined }));
}

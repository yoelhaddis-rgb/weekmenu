import { daysBetween } from "./algorithm/dates";
import { isSizeLine } from "./bonus-match";

/**
 * Parser voor de gekopieerde tekst van ah.nl/bonus (innerText van de pagina). Pure functie: geen netwerk, geen bestanden.
 * Alleen AH-boodschappensecties; Gall & Gall, Etos, AH Voordeelshop en online-aanbiedingen worden overgeslagen.
 *
 * Een kaart in de echte tekst: naam / (label) / actieregel / naam nog eens / (prijzen) / (inhoud) / "0" / "0".
 * De bonusweek komt alleen uit de ene weekkop bovenaan ("16 t/m 22 nov").
 */

export type BonusSoort = "enkel-prijs" | "enkel-procent" | "enkel-korting" | "meerstuks" | "bezorging" | "onbekend";

export interface BonusActie {
  naam: string;
  /** De actieregel zoals AH hem toont, bijvoorbeeld "voor 3.49" of "2 stuks 17.99 / 1 stuk 9.99". */
  actietekst: string;
  soort: BonusSoort;
  actieprijs?: number;
  normalePrijs?: number;
  /** Inhoud zoals AH die noemt: "500 g", "per stuk", "ca. 480 g". */
  inhoud?: string;
  procent?: number;
  kortingEuro?: number;
  /** Er hoort een voetnoot bij ("*M.u.v. ..."): het assortiment heeft uitzonderingen. */
  voetnoot?: boolean;
  /** Gezet samen met `uitgesloten`: de kaart heeft een regel buiten de witte lijst of een voorwaarde. */
  voorwaarde?: boolean;
  /** Reden waarom deze actie nooit toegepast mag worden, ook niet met --accept (regel buiten de witte lijst, meerstuks, voorwaarde, looptijd). */
  uitgesloten?: string;
  /** Waarom deze actie hooguit twijfel is, ook als naam en inhoud kloppen (bijvoorbeeld een onbekende regel in de kop). */
  twijfel?: string;
  /** De bonusweek uit de ene geldige weekkop bovenaan; ontbreekt als die er niet (eenduidig) is. */
  week?: BonusWeek;
}

export interface BonusWeek {
  /** Eerste dag (ISO). */
  vanaf: string;
  /** Laatste dag (ISO). */
  tot: string;
}

export interface BonusParse {
  week: BonusWeek | null;
  /** Waarom er geen bonusweek is (geen kop, meer dan één datumreeks, geen maandag t/m zondag); dan is niets schrijfbaar. */
  weekFout?: string;
  acties: BonusActie[];
}

const MONTHS = ["jan", "feb", "mrt", "apr", "mei", "jun", "jul", "aug", "sep", "okt", "nov", "dec"];
const MONTH = "(?:jan(?:uari)?|feb(?:ruari)?|mrt|maart|apr(?:il)?|mei|juni?|juli?|aug(?:ustus)?|sep(?:t(?:ember)?)?|okt(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
/** Een datumreeks met een maand, waar dan ook in een regel: "16 t/m 22 nov", "30 nov. t/m 6 dec.", "23 t/m 25 nov 2026", "16-22 nov". */
const DATE_RANGE_SRC = `(\\d{1,2})(?: (${MONTH})\\.?)?(?: (\\d{4}))? ?(?:t\\/m|tot en met|tot|-|–) ?(\\d{1,2}) (${MONTH})\\.?(?: (\\d{4}))?(?![a-z])`;
const LETTER = "a-zà-ÿ";
const WEEKDAY = "(?:maandag|dinsdag|woensdag|donderdag|vrijdag|zaterdag|zondag|zon|zat|ma|di|wo|do|vr|za|zo)";
/** "t/m" in elke vorm ("t/m", "t / m", "tot en met"). */
const TM_ANY = /t\s*\/\s*m|tot en met/i;
/** Een maandwoord tussen niet-letters: "nov", "20-november", "nov.", "sept". */
const MONTH_TOKEN = new RegExp(`(?<![${LETTER}])${MONTH}(?![${LETTER}])`, "i");
/** Een weekdag naast een cijfer: "vr. 20", "ma.23", "20 za". */
const WEEKDAY_NEAR_DIGIT = new RegExp(
  `(?<![${LETTER}])${WEEKDAY}\\.?(?![${LETTER}])[\\s.,-]*\\d|\\d[\\s.,-]*${WEEKDAY}\\.?(?![${LETTER}])`,
  "i",
);
/** Datumachtig voor een productnaam: maand of weekdag bij een cijfer. "t/m" mag in een naam ("t/m 23 wasbeurten", "2 t/m 5*"). */
const isDateLikeName = (line: string) => MONTH_TOKEN.test(line) || WEEKDAY_NEAR_DIGIT.test(line);
/** Datumachtig buiten de naamregels: ook elke regel met "t/m". Alleen de ene weekkop mag datumachtig zijn. */
export const isDateLike = (line: string) => TM_ANY.test(line) || isDateLikeName(line);
/** De weekkop: de hele regel is precies één datumreeks. */
const WEEK_LINE = new RegExp(`^${DATE_RANGE_SRC}$`, "i");

const AFDELINGEN = new Set(
  [
    "Groente, aardappelen", "Fruit, verse sappen", "Maaltijden, salades", "Vlees", "Vis",
    "Vegetarisch, vegan en plantaardig", "Vleeswaren", "Kaas", "Zuivel, eieren", "Bakkerij", "Glutenvrij",
    "Borrel, chips, snacks", "Pasta, rijst, wereldkeuken", "Soepen, sauzen, kruiden, olie", "Koek, snoep, chocolade",
    "Ontbijtgranen, beleg", "Tussendoortjes", "Diepvries", "Koffie, thee", "Frisdrank, sappen, water", "Bier, wijn, aperitieven",
    "Drogisterij", "Gezondheid en sport", "Huishouden", "Baby en kind", "Koken, tafelen, vrije tijd",
  ].map((s) => s.toLowerCase()),
);
const EXCLUDED_SECTIONS = new Set(["gall & gall acties", "gall & gall premium", "etos acties", "ah voordeelshop", "online aanbiedingen"]);

/** Bekende neutrale regels: ze sluiten niet uit en maken ook niets schrijfbaar. */
const NEUTRAL = /^(?:alleen in de winkel|vers uit onze oven|uitgelicht|feestfavoriet)$/i;
/** Het einde van een advertentieblok; de regels erboven (tot de vorige kaart) horen bij de advertentie. */
const ADVERTENTIE = /^advertentie$/i;
/** Bekende regels die de kaart altijd uitsluiten: product niet leverbaar, op=op, alleen online. */
const EXCLUDING = /^(?:kies alternatief|uit het assortiment|op=op|online)$/i;
/** Elke looptijdregel sluit uit; ook "hele week" (die staat alleen op bezorgkaarten). */
const TIMING = /^(?:Vandaag|Morgen|hele week|Nog \d+ dag(?:en)?|t\/m .+|Vanaf .+)$/i;
/**
 * Woorden die een voorwaarde of meerstuks-binding verraden in de productnaam. Zo'n actie wordt nooit toegepast, ook niet met --accept.
 */
const CONDITION_WORDS =
  /bij aankoop|bij afname|afname|\bvanaf\b|\bper \d|bonus ?box|premium|\bmet je\b|\balleen\b|\bmax(?:imaal|\.|\s*\d)|\bmin(?:imaal|\.|\s*\d)|\bonline\b|\bapp\b|\*|t\/m \d+ stuks|\b\d+e\b|\bbij \d|per klant|\bgratis\b|\b\d+ ?\+ ?\d|\b\d+ voor\b|\bgeldig/i;
/** Elk looptijdwoord in de productnaam sluit uit. */
const DURATION_WORDS =
  /\b(?:vandaag|morgen|overmorgen|week|weekend|nog \d+ dag(?:en)?|dagen|t\/m|tot en met|tot|vanaf|maandag|dinsdag|woensdag|donderdag|vrijdag|zaterdag|zondag)\b/i;
/** Een regel die met een voorwaarde of looptijd begint ("Bonus Box", "bij afname van 2", "vanaf 3", "Vandaag") is nooit een productnaam. */
const CONDITION_LABEL =
  /^(?:(?:mijn|extra|exclusief voor) )?(?:bonus ?box|premium|bij (?:aankoop|afname)|afname|vanaf|\d+ stuks?\b|alleen|max(?:imaal)?\b|min(?:imaal)?\b|met je|per klant|op=op|online|app\b|\*|gratis|geldig|vandaag|morgen|overmorgen|nog \d|t\/m|tot\b)/i;
const FULL_WEEK = /^hele week$/i;
const PRICE_LINE = /^\d+[.,]\d{2}$/;
/** De teller van het mandje op de kaart (twee keer "0"); zegt niets over de actie. */
const COUNTER_LINE = "0";
const TIER = /^(\d+) stuks? (?:(\d+)%|(\d+[.,]\d{2}))$/;
/** Een prijs per gewicht ("100 gram 1.79", "per 100 gram 1.59") is geen prijs voor onze verpakking. */
const PER_WEIGHT = /^(?:per )?\d+ ?(?:gram|gr|g|kilo|kg|ml|cl|liter|l) \d+[.,]\d{2}$/i;

const num = (s: string) => Number(s.replace(",", "."));

function monthIndex(name: string): number {
  const i = MONTHS.indexOf(name.slice(0, 3).toLowerCase());
  if (i < 0) throw new Error(`onbekende maand "${name}"`);
  return i;
}

const iso = (y: number, m: number, d: number) => `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

/** Zet "16 t/m 22 nov" om in ISO-datums; zonder jaar wint de dichtstbijzijnde passende dag bij `today` (jaarwisseling). */
function parseWeek(line: string, today: string): BonusWeek | null {
  try {
    return parseWeekUnsafe(line, today);
  } catch {
    return null;
  }
}

function parseWeekUnsafe(line: string, today: string): BonusWeek | null {
  const m = WEEK_LINE.exec(line);
  if (!m) return null;
  const endMonth = monthIndex(m[5]);
  const startMonth = m[2] ? monthIndex(m[2]) : endMonth;
  const startYearGiven = m[3] ? Number(m[3]) : undefined;
  const endYearGiven = m[6] ? Number(m[6]) : undefined;
  let vanaf: string;
  if (startYearGiven !== undefined) vanaf = iso(startYearGiven, startMonth, Number(m[1]));
  else if (endYearGiven !== undefined) vanaf = iso(startMonth > endMonth ? endYearGiven - 1 : endYearGiven, startMonth, Number(m[1]));
  else {
    const todayYear = Number(today.slice(0, 4));
    const candidates = [todayYear - 1, todayYear, todayYear + 1].map((y) => iso(y, startMonth, Number(m[1])));
    vanaf = candidates.reduce((best, c) => (Math.abs(daysBetween(today, c)) < Math.abs(daysBetween(today, best)) ? c : best));
  }
  const startYear = Number(vanaf.slice(0, 4));
  let tot = iso(endYearGiven ?? startYear, endMonth, Number(m[4]));
  if (endYearGiven === undefined && daysBetween(vanaf, tot) < 0) tot = iso(startYear + 1, endMonth, Number(m[4]));
  // Een ongeldige dag (31 feb) laat daysBetween al gooien. Een bonusweek is altijd maandag t/m zondag (precies 7 dagen).
  if (daysBetween(vanaf, tot) !== 6) return null;
  if (new Date(`${vanaf}T00:00:00Z`).getUTCDay() !== 1) return null;
  return { vanaf, tot };
}

interface ActionHead {
  soort: BonusSoort;
  actietekst: string;
  actieprijs?: number;
  procent?: number;
  kortingEuro?: number;
  /** Deze actieregel sluit de kaart altijd uit (prijs per gewicht). */
  uitsluiten?: string;
}

/** Eén actieregel; null als de regel geen actie is. */
function readActionHead(line: string): ActionHead | null {
  let m: RegExpExecArray | null;
  if ((m = /^voor (\d+[.,]\d{2})$/.exec(line))) return { soort: "enkel-prijs", actietekst: line, actieprijs: num(m[1]) };
  if ((m = /^(\d+)% korting$/.exec(line))) return { soort: "enkel-procent", actietekst: line, procent: Number(m[1]) };
  if ((m = /^€(\d+(?:[.,]\d{1,2})?) korting$/.exec(line))) return { soort: "enkel-korting", actietekst: line, kortingEuro: num(m[1]) };
  if (/^€\d+(?:[.,]\d{1,2})? bezorgkorting$/.test(line) || /^gratis bezorging/i.test(line)) return { soort: "bezorging", actietekst: line };
  if (/^\d+ voor \d+[.,]\d{2}$/.test(line) || /^\d+ ?\+ ?\d+ gratis$/.test(line) || /^\d+e halve prijs$/.test(line) || /^\d+% korting per \d+ stuks$/.test(line)) {
    return { soort: "meerstuks", actietekst: line };
  }
  // Een staffelregel (2 stuks 17.99, 1 stuk 9.99) is altijd een meerstuks-actie: het enkelstuks-deel nemen we bewust niet over.
  if (TIER.test(line)) return { soort: "meerstuks", actietekst: line };
  if (PER_WEIGHT.test(line)) return { soort: "onbekend", actietekst: line, uitsluiten: `prijs per gewicht (${line})` };
  return null;
}

/** Bekende menu- en navigatieregels in de kop van ah.nl/bonus. */
const KOP_BEKEND =
  /^(?:ga naar hoofdinhoud|producten|bonus|meer|deze week in de bonus|mijn bonus box|gratis bezorging|eerder gekocht|login om te bekijken|bonusfolder|blader door de bonusfolder|bonus per afdeling|\d+ aanbiedingen|activeer \d+ extra aanbiedingen!?)$/i;

const isHeading = (line: string) => AFDELINGEN.has(line.toLowerCase()) || EXCLUDED_SECTIONS.has(line.toLowerCase());

/** Kan deze regel een productnaam zijn? Alles wat een bekende andere vorm heeft, niet. */
function isNameCandidate(line: string): boolean {
  return !(
    isHeading(line) || NEUTRAL.test(line) || ADVERTENTIE.test(line) || EXCLUDING.test(line) || TIMING.test(line) ||
    CONDITION_LABEL.test(line) || PRICE_LINE.test(line) || line === COUNTER_LINE || isSizeLine(line) ||
    readActionHead(line) !== null || isDateLikeName(line)
  );
}

/** Begint op regel `i` een kaart? Dan staat dezelfde naam 2 tot 4 regels later nog eens; geeft die index terug. */
function cardEnd(lines: string[], i: number): number | undefined {
  if (!isNameCandidate(lines[i])) return undefined;
  for (let j = i + 2; j <= i + 4 && j < lines.length; j++) {
    const between = lines[j - 1];
    if (isHeading(between) || ADVERTENTIE.test(between) || PRICE_LINE.test(between) || between === COUNTER_LINE || isSizeLine(between)) return undefined;
    if (lines[j] === lines[i]) return j;
  }
  return undefined;
}

/** Een kaart in opbouw: kop (naam, actieregels, naam) en staart (prijzen, inhoud, teller). */
interface Card {
  naam: string;
  heads: ActionHead[];
  prices: number[];
  inhoud?: string;
  /** Aantal tellerregels "0" in de staart. */
  tellers: number;
  /** Reden waarom de kaart uitgesloten is. */
  uitgesloten?: string;
  voetnoot: boolean;
  /** Valt in een overgeslagen sectie (Gall & Gall, Etos, ...): wel gelezen, niet teruggegeven. */
  overslaan: boolean;
  /** Een onbekende regel in de staart waarna nog geen prijs, inhoud of teller kwam: misschien hoort hij bij de volgende kaart. */
  open?: string;
}

const sluitUit = (card: Card | undefined, reden: string) => {
  if (card) card.uitgesloten ??= reden;
};

/** Een regel met een voorwaarde-, looptijd-, datum- of uitsluitwoord ("Exclusief voor AH Premium", "gratis", "op=op"). */
const AD_VOORWAARDE =
  /(?<![a-zà-ÿ])(?:alleen|uitsluitend|exclusief|premium|[a-zà-ÿ]*leden|lid|box|app|online|vanaf|bij aankoop|bij afname|max|gratis|voorwaarden?|actie|t\s*\/\s*m)(?![a-zà-ÿ])/i;
/** Rond een advertentie: eerst de bekende neutrale regels, daarna een brede woordenlijst; twijfel telt als voorwaarde. */
const isVoorwaardeAchtig = (line: string) =>
  !NEUTRAL.test(line) && (AD_VOORWAARDE.test(line) || CONDITION_WORDS.test(line)) || CONDITION_LABEL.test(line) || DURATION_WORDS.test(line) || EXCLUDING.test(line) || TIMING.test(line) || isDateLike(line) || /exclusief/i.test(line);

/** De regels van een advertentieblok: "Advertentie" en de onbekende regels erboven, tot de vorige kaart of een bekende regel. */
function advertentieRegels(lines: string[]): Set<number> {
  const ad = new Set<number>();
  lines.forEach((line, k) => {
    if (!ADVERTENTIE.test(line)) return;
    ad.add(k);
    for (let m = k - 1; m >= 0; m--) {
      const l = lines[m];
      // De herhaalde naam van de vorige kaart stopt het blok; net als elke bekende vorm en elke voorwaarde of looptijd.
      const herhaling = [2, 3, 4].some((d) => m - d >= 0 && lines[m - d] === l);
      if (herhaling || !isNameCandidate(l) || ad.has(m) || l.startsWith("*")) break;
      ad.add(m);
    }
  });
  return ad;
}

/**
 * Leest de geplakte tekst. Week: precies één datumreeks in de hele tekst, als eigen regel vóór de eerste kaart, maandag t/m
 * zondag. Anders is er geen week (`weekFout`) en is niets schrijfbaar.
 *
 * Witte lijst per kaart: in de kop (tussen naam en herhaalde naam) alleen actieregels en neutrale labels; in de staart alleen
 * hooguit twee prijzen, één inhoudsregel, de teller "0" (twee keer) en neutrale regels. Elke andere regel ("op=op", "online",
 * "Kies alternatief", een voetnoot, een looptijd, onbekende tekst) sluit de kaart uit. Volgt er na zo'n regel geen prijs,
 * inhoud of teller meer, of staat hij na de teller, dan is niet zeker bij welke kaart hij hoort: dan sluit hij ook de volgende
 * kaart uit. Een voetnoot direct onder een naam met "*" hoort bij die kaart. Een advertentieblok is neutraal en sluit de kaart ervoor af.
 */
export function parseBonusText(text: string, today: string): BonusParse {
  // Eerst alle Unicode-witruimte (harde spatie U+00A0, smalle harde spatie U+202F, ...) naar een gewone spatie, vóór elke herkenning.
  const lines = text
    .split(/\r\n|[\n\r\u2028\u2029\u0085]/)
    .map((l) => l.replace(/[\s\u200b\u2060]+/g, " ").trim())
    .filter(Boolean);

  // De afdelingenlijst in het menu eindigt op "Etos acties"; daarna begint de echte inhoud.
  const menuEnd = lines.findIndex((l) => l.toLowerCase() === "etos acties");
  const start = menuEnd >= 0 ? menuEnd + 1 : 0;
  const ad = advertentieRegels(lines);

  // De kandidaat-weekkop: de eerste regel die precies een datumreeks is; die slaan we over zolang er nog geen kaart was.
  const headerIdx = lines.findIndex((l) => WEEK_LINE.test(l));
  // De naamregels van de kaarten (naam en herhaling): die mogen "t/m" bevatten.
  const naamRegels = new Set<number>();

  const cards: Card[] = [];
  let excluded = false;
  let firstCard = -1;
  // De kaart waarvan we de staart lezen; leeg na een advertentie of vóór de eerste kaart.
  let tail: Card | undefined;
  // Een regel die de volgende kaart uitsluit (tussen twee kaarten).
  let loose: string | undefined;
  const endTail = () => {
    if (tail?.open !== undefined) loose ??= tail.open;
    tail = undefined;
  };

  for (let i = start; i < lines.length; ) {
    const line = lines[i];
    if (i === headerIdx && cards.length === 0) {
      i++;
      continue;
    }
    if (ad.has(i)) {
      // Ook in een advertentieblok telt elke voorwaarde: die hoort mogelijk bij de kaart ervoor, dus die kaart is uitgesloten.
      if (isVoorwaardeAchtig(line)) sluitUit(cards[cards.length - 1], `voorwaarde "${line}" bij een advertentie`);
      endTail();
      i++;
      continue;
    }
    const end = cardEnd(lines, i);
    if (end !== undefined) {
      endTail();
      if (firstCard < 0) firstCard = i;
      naamRegels.add(i).add(end);
      const card: Card = { naam: line, heads: [], prices: [], tellers: 0, voetnoot: false, overslaan: excluded };
      for (let k = i + 1; k < end; k++) {
        const head = readActionHead(lines[k]);
        if (head) card.heads.push(head);
        else if (!NEUTRAL.test(lines[k])) sluitUit(card, `regel "${lines[k]}" in de kaart`);
      }
      if (loose !== undefined) sluitUit(card, `regel "${loose}" vóór de kaart`);
      loose = undefined;
      cards.push(card);
      tail = card;
      i = end + 1;
      continue;
    }
    i++;
    if (isHeading(line)) {
      // Een afdelingskop is neutraal; een sectiekop van Gall & Gall, Etos, ... zet het overslaan aan.
      excluded = EXCLUDED_SECTIONS.has(line.toLowerCase());
      continue;
    }
    if (NEUTRAL.test(line)) continue;
    // "hele week" hoort bij een bezorgkaart ("gratis bezorging bij 12 euro") en is daar neutraal; elders sluit hij uit.
    if (FULL_WEEK.test(line) && tail?.heads.some((h) => h.soort === "bezorging") && tail.tellers === 0) continue;
    if (!tail) {
      // Tussen twee kaarten (na een advertentie): deze regel sluit de volgende kaart uit. Een voorwaarde rond een advertentie
      // kan ook bij de kaart vóór de advertentie horen: die sluiten we dan ook uit.
      if (isVoorwaardeAchtig(line)) sluitUit(cards[cards.length - 1], `voorwaarde "${line}" bij een advertentie`);
      loose ??= line;
      continue;
    }
    if (tail.tellers > 0) {
      if (line === COUNTER_LINE && tail.tellers < 2) { tail.tellers++; continue; }
      // Na de teller hoort niets meer bij de kaart: de regel sluit deze én de volgende kaart uit.
      sluitUit(tail, `regel "${line}" na de kaart`);
      loose ??= line;
      continue;
    }
    if (line === COUNTER_LINE) { tail.tellers++; tail.open = undefined; continue; }
    if (PRICE_LINE.test(line) && tail.prices.length < 2 && tail.inhoud === undefined) { tail.prices.push(num(line)); tail.open = undefined; continue; }
    if (isSizeLine(line) && tail.inhoud === undefined) { tail.inhoud = line; tail.open = undefined; continue; }
    if (line.startsWith("*")) {
      tail.voetnoot = true;
      sluitUit(tail, `voetnoot "${line}"`);
      // Alleen onder een naam met "*" is duidelijk bij welke kaart de voetnoot hoort.
      if (!tail.naam.includes("*")) tail.open ??= line;
      continue;
    }
    sluitUit(tail, EXCLUDING.test(line) || TIMING.test(line) ? `"${line}"` : `onbekende regel "${line}" in de kaart`);
    tail.open ??= line;
  }
  endTail();

  // De week: precies één datumachtige regel in de hele tekst (naamregels van kaarten niet meegeteld), en dat is de weekkop
  // bovenaan (vóór de eerste kaart), maandag t/m zondag.
  const datumRegels = lines.flatMap((l, k) => (isDateLike(l) && !naamRegels.has(k) ? [k] : []));
  let week: BonusWeek | null = null;
  let weekFout: string | undefined;
  if (datumRegels.length === 0) weekFout = "geen weekkop gevonden (bijvoorbeeld '16 t/m 22 nov')";
  else if (datumRegels.length > 1) weekFout = `meer dan één datumregel in de tekst (${datumRegels.map((k) => `"${lines[k]}"`).join(", ")})`;
  else if (datumRegels[0] !== headerIdx) weekFout = `datumregel "${lines[datumRegels[0]]}" is geen weekkop`;
  else if (firstCard >= 0 && headerIdx > firstCard) weekFout = `weekkop "${lines[headerIdx]}" staat niet bovenaan`;
  else {
    week = parseWeek(lines[headerIdx], today);
    if (week === null) weekFout = `weekkop "${lines[headerIdx]}" is geen maandag t/m zondag`;
  }

  // De kop (alles vóór de eerste kaart) moet uit bekende menu- en navigatieregels bestaan. De hero-tekst wisselt elke week;
  // een onbekende regel maakt daarom alles hooguit twijfel (met --accept wel te schrijven).
  const kopEinde = firstCard >= 0 ? firstCard : lines.length;
  const kopOnbekend = lines.slice(0, kopEinde).filter((l, k) => k !== headerIdx && !isHeading(l) && !KOP_BEKEND.test(l) && !(ad.has(k) && !isVoorwaardeAchtig(l)));
  const kopTwijfel = kopOnbekend.length > 0 ? `onbekende regel in de kop ("${kopOnbekend[0]}"${kopOnbekend.length > 1 ? ` en ${kopOnbekend.length - 1} meer` : ""}): controleer met de hand` : undefined;

  const acties: BonusActie[] = [];
  for (const card of cards) {
    // Zonder actieregel (alleen "Feestfavoriet") is er niets om te schrijven.
    if (card.overslaan || card.heads.length === 0) continue;
    const nameLine = card.naam;
    let uitgesloten = card.uitgesloten;
    // Vangnet: voorwaarde- of looptijdwoorden in de naam. Een aantal stuks in de naam is een verpakking ("(2 stuks)").
    if (CONDITION_WORDS.test(nameLine)) uitgesloten ??= `voorwaarde "${nameLine}": geldt niet voor één stuk zonder meer`;
    if (DURATION_WORDS.test(nameLine)) uitgesloten ??= `looptijd "${nameLine}": niet zeker de hele bonusweek`;

    const { heads } = card;
    let head: ActionHead;
    if (heads.some((h) => h.soort === "bezorging")) head = heads.find((h) => h.soort === "bezorging")!;
    else if (heads.length > 1) {
      // Een staffel of meerdere actieregels in één kaart ("2 stuks 17.99" + "1 stuk 9.99"): nooit een bonus.
      head = { soort: "meerstuks", actietekst: heads.map((h) => h.actietekst).join(" / ") };
      uitgesloten ??= `meerdere actieregels (${head.actietekst})`;
    } else head = { ...heads[0] };
    if (head.uitsluiten) uitgesloten ??= head.uitsluiten;
    if (head.soort === "meerstuks") uitgesloten ??= `meerstuks (${head.actietekst})`;
    const actie: BonusActie = { naam: nameLine.replace(/\*+$/, "").trim(), ...head };
    delete (actie as BonusActie & { uitsluiten?: string }).uitsluiten;
    if (week) actie.week = week;
    if (kopTwijfel) actie.twijfel = kopTwijfel;
    if (uitgesloten) {
      actie.voorwaarde = true;
      actie.uitgesloten = uitgesloten;
    }
    if (card.inhoud) actie.inhoud = card.inhoud;
    if (card.voetnoot || nameLine.includes("*")) actie.voetnoot = true;
    const prices = card.prices;
    if (head.soort === "enkel-prijs") {
      if (prices.length >= 2) actie.normalePrijs = prices[1];
      else if (prices.length === 1 && prices[0] !== head.actieprijs) actie.normalePrijs = prices[0];
    } else if (head.soort === "enkel-procent") {
      if (prices.length >= 2) { actie.actieprijs = prices[0]; actie.normalePrijs = prices[1]; }
    } else if (prices.length > 0) {
      actie.normalePrijs = prices[prices.length - 1];
    }
    acties.push(actie);
  }
  return { week, ...(weekFout !== undefined && { weekFout }), acties };
}

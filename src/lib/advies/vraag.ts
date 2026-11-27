import type { Ingredient, Recipe } from "../algorithm/types";
import type { Diet } from "../diet";
import { STOPWOORDEN, ZOEKWOORDEN, normaliseer, stam, woorden } from "./tekst";

/** Langer lezen we niet: een halve vraag kan een harde eis missen. */
export const MAX_VRAAG = 200;

/** Het gerecht moet minstens één van deze ingrediënten bevatten. */
export interface Groep {
  label: string;
  ids: string[];
}

export interface GelezenVraag {
  soort: "ok";
  dieet: Diet;
  maxMinuten: number | null;
  keuken: string | null;
  wel: Groep[];
  niet: string[];
  /** Wat de bezoeker uitsloot, op woordstam: mag ook niet in naam, beschrijving of stappen staan. */
  nietWoorden: string[];
  /** Zoekwoorden zonder vaste betekenis; die bepalen alleen de volgorde. */
  zoek: string[];
  /** Woorden die alleen de volgorde bepalen (document-uitbreiding); dan zijn treffers suggesties, geen bewezen antwoord. */
  sfeer: string[];
}

export type Vraag = GelezenVraag | { soort: "onduidelijk" | "niet-ondersteund"; reden: string };

/** Wat onze data niet kan bewijzen. Nooit half beantwoorden. */
const NIET_ONDERSTEUND =
  /allerg|anafyla|epipen|astma|eczeem|netelroos|\bbraak|braken\b|overgeven|(lip|tong|keel|gezicht)\b.{0,20}\b(dik|opgezet|zwel)|(dikke|opgezette) (lip|tong|keel)|intoleran|[a-z]vrij\b|\bvrij van\b|-\s*vrij\b|\btegen\b|verdraag|gevoelig|gluten|lactose|zuivel|coeliak|\bnoten?\b|notenvrij|pinda|vegan|plantaardig|halal|kosher|koolhydra|calorie|kcal|eiwit|proteine|gezond|afval|diabet|suikervrij|zoutarm|vetarm|zwanger|goedko|voordelig|budget|euro|€|prijs|kosten/;

const SOORTEN: Record<string, string[]> = {
  kip: ["kipfilet"], pasta: ["spaghetti"], spaghetti: ["spaghetti"], noedels: ["mienoedels"], mie: ["mienoedels"],
  bonen: ["zwarte_bonen", "kidneybonen", "sperziebonen"], kaas: ["parmezaan", "mozzarella", "geraspte_kaas", "feta"],
  linzen: ["rode_linzen"], yoghurt: ["griekse_yoghurt"], tomaten: ["tomaten", "tomatenblokjes"], olie: ["olijfolie", "zonnebloemolie"],
  ei: ["ei"], eieren: ["ei"], uien: ["ui"], rijst: ["rijst", "risottorijst"], zalm: ["zalm"], gehakt: ["gehakt"], peper: ["rode_peper"],
  paddenstoel: ["champignons"], paddenstoelen: ["champignons"], kookroom: ["room"], roomboter: ["boter"], currypasta: ["rode_currypasta"], wraps: ["wraps"], pita: ["pita"], naan: ["naan"], aardappel: ["aardappelen"],
  parmezaan: ["parmezaan"], basilicum: ["basilicum"], komijn: ["komijn"], noedel: ["mienoedels"], tortilla: ["wraps"],
};
const KEUKENS: Record<string, string> = {
  italiaans: "italiaans", aziatisch: "aziatisch", azie: "aziatisch", mexicaans: "mexicaans", nederlands: "nederlands", hollands: "nederlands", grieks: "grieks", indiaas: "indiaas", indias: "indiaas", turks: "turks",
};
const ONTKENNERS = new Set(["geen", "zonder", "niet", "nooit", "behalve"]);
const EINDE_ONTKENNING = new Set(["maar", "wel", "met", "ik", "wil", "graag", "heb", "liefst", ";"]);
const SCHEIDERS = new Set([",", "en", "of", "noch", "ook"]);

export const stamZin = (tekst: string) => woorden(tekst).map(stam).join(" ");

/** Alle namen waarmee een ingrediënt of soort genoemd kan worden, op woordstam. */
export function ingredientNamen(ingredienten: Record<string, Ingredient>): Map<string, Groep> {
  const namen = new Map<string, Groep>();
  const zet = (naam: string, ids: string[], label = naam) => namen.set(stamZin(naam), { label, ids });
  for (const [id, i] of Object.entries(ingredienten)) {
    const kaal = i.naam.replace(/\(.*?\)/g, "").trim();
    for (const deel of kaal.split("/")) zet(deel.trim().toLowerCase(), [id], kaal.split("/")[0].trim().toLowerCase());
    zet(id.replace(/_/g, " "), [id], kaal.split("/")[0].trim().toLowerCase());
  }
  for (const [naam, ids] of Object.entries(SOORTEN)) zet(naam, ids);
  const perCategorie = (c: string) => Object.entries(ingredienten).filter(([, i]) => i.categorie === c).map(([id]) => id);
  zet("vlees", perCategorie("vlees"));
  zet("vis", perCategorie("vis"));
  return namen;
}

export function receptTekst(r: Recipe, ingredienten: Record<string, Ingredient>): string {
  return [r.naam, r.naam, r.keuken, ...r.ingredienten.map((l) => ingredienten[l.id]?.naam ?? ""), r.beschrijving ?? "", ...(r.stappen ?? [])].join(" ");
}

export function leesTijd(invoer: string): { tekst: string; max: number | null } | string {
  let t = invoer
    .replace(/anderhalf ?uur(tje)?|anderhalve uur/g, "90 minuten")
    .replace(/drie ?kwartier/g, "45 minuten")
    .replace(/(een )?half ?uur(tje)?/g, "30 minuten")
    .replace(/(een )?kwartier(tje)?/g, "15 minuten")
    .replace(/\b(een|1) uur(tje)?\b/g, "60 minuten");
  if (/\d\s*[.,]\s*\d|\d\s*(-|–|tot|a)\s*\d/.test(t)) return "Ik kan deze tijd niet precies lezen. Noem één maximum in hele minuten.";
  t = t.replace(/\b(\d{1,2}) ?uur\b/g, (_, n) => `${Number(n) * 60} minuten`);
  const gevonden: number[] = [];
  let fout = false;
  t = t.replace(
    /((?:niet )?(?:meer|minder|langer|korter) dan|minstens|minimaal|vanaf|boven|onder|hoogstens|hooguit|maximaal|uiterlijk|max\.?|binnen|in)?( de| het)? ?\b(\d{1,4}) ?(minuten|minuut|min\b\.?)?/g,
    (heel, voor: string | undefined, _l, getal: string, eenheid: string | undefined) => {
      const n = Number(getal);
      if (!eenheid && !/^(max|hoog|uiterlijk)/.test(voor ?? "")) fout = true;
      if (/^(meer|langer)|^niet (minder|korter)|minstens|minimaal|vanaf|boven/.test(voor ?? "")) fout = true;
      gevonden.push(/^(minder|korter|onder)/.test(voor ?? "") ? n - 1 : n);
      return " ; ";
    },
  );
  if (fout || /\b(min|max)(imaal|\.)?\s*$/.test(t.trim())) return "Ik begrijp alleen een maximumtijd, zoals “maximaal 30 minuten”.";
  if (new Set(gevonden).size > 1) return "Je noemt meer dan één tijd. Noem één maximum, zoals “maximaal 30 minuten”.";
  if (gevonden.some((n) => n < 1)) return "Een maximumtijd moet minstens 1 minuut zijn.";
  return { tekst: t, max: gevonden[0] ?? null };
}

/**
 * Leest een Nederlandse vraag met vaste regels; hier komt geen model aan te pas. Wat een harde eis zou kunnen zijn maar
 * niet zeker te lezen is (een onbekende ontkenning, een onduidelijke tijd), levert "onduidelijk" op en geen recepten.
 */
export function leesVraag(ruw: string, ingredienten: Record<string, Ingredient>): Vraag {
  const onduidelijk = (reden: string): Vraag => ({ soort: "onduidelijk", reden });
  if (ruw.length > MAX_VRAAG) return onduidelijk(`Je vraag is te lang. Gebruik hoogstens ${MAX_VRAAG} tekens.`);
  const tekst = normaliseer(ruw);
  if (NIET_ONDERSTEUND.test(tekst))
    return { soort: "niet-ondersteund", reden: "Daar kan ik niet op filteren: onze receptgegevens bevatten geen gecontroleerde informatie over allergieën, voedingswaarde, vegan of prijs in deze zoekfunctie. Lees altijd de etiketten." };
  // Alleen gewone letters, cijfers en leestekens op hun gewone plek: een symbool (🚫, <, -ui) kan een eis zijn.
  if (/['’](?![a-z])/i.test(ruw) || !/^(?:[a-z0-9]+(?:-[a-z]+)*|[\s,;]|(?<=[a-z0-9])[.!?])*$/.test(tekst)) return onduidelijk("Ik begrijp een teken in je vraag niet. Gebruik gewone woorden, zoals “zonder ui” of “maximaal 30 minuten”.");
  const tijd = leesTijd(tekst);
  if (typeof tijd === "string") return onduidelijk(tijd);

  const namen = ingredientNamen(ingredienten);
  const tokens = tijd.tekst.replace(/[.!?]/g, " ; ").match(/[a-z0-9]+|[,;]/g) ?? [];
  let dieet: Diet = "alles";
  let keuken: string | null = null;
  const wel: Groep[] = [];
  const niet = new Set<string>();
  const nietWoorden: string[] = [];
  const zoek: string[] = [];
  const nietHerkend: string[] = [];
  let ontkend = false;
  let gebruikt = 0;
  let vorigeScheider = false;
  let vorigeGroep = false;
  let ofOpen = false;
  let dubbelzinnig = false;

  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    const scheider = SCHEIDERS.has(t);
    if (ONTKENNERS.has(t)) {
      if (ontkend && gebruikt === 0) return onduidelijk("Ik begrijp niet goed wat je níet wilt. Schrijf bijvoorbeeld “zonder ui”.");
      ontkend = true; gebruikt = 0; vorigeScheider = false; dubbelzinnig = false;
      continue;
    }
    // "geen ui of (ook maar) iets met knoflook": na of/noch/ook is niet zeker of de ontkenning doorloopt.
    if (ontkend && ["of", "noch", "ook"].includes(t)) dubbelzinnig = true;
    if (ontkend && t === "maar" && !["met", "wel", "ik", "graag", "liefst", "geen", "zonder", "niet"].includes(tokens.slice(i + 1).find((x) => x !== ",") ?? "")) return onduidelijk("Ik begrijp niet goed wat je níet wilt. Schrijf bijvoorbeeld “zonder ui”.");
    if (ontkend && EINDE_ONTKENNING.has(t)) {
      if (dubbelzinnig && t !== ";") return onduidelijk("Ik begrijp niet goed wat je níet wilt. Schrijf bijvoorbeeld “zonder ui en knoflook”.");
      if (gebruikt === 0) return onduidelijk("Ik begrijp niet goed wat je níet wilt. Schrijf bijvoorbeeld “zonder ui”.");
      ontkend = false;
      continue;
    }
    if (t === "noch" && !ontkend) return onduidelijk("Ik begrijp niet goed wat je níet wilt. Schrijf bijvoorbeeld “zonder ui”.");
    if (t === "of" && !ontkend) {
      if (!vorigeGroep) return onduidelijk("“Of” begrijp ik alleen tussen twee ingrediënten.");
      ofOpen = true;
      continue;
    }
    if (scheider || t === ";") { vorigeScheider = true; continue; }

    const isDieet = /^(vegetari(sch|sche|er|ers)|vega|vegetarier)$/.test(t) ? "vegetarisch" : /^pes[ck][eo]tari(sch|sche|er|ers)$/.test(t) ? "pescotarisch" : null;
    if (ofOpen && isDieet) return onduidelijk("“Of” begrijp ik alleen tussen twee ingrediënten.");
    if (isDieet) {
      vorigeGroep = false;
      if (ontkend) {
        if (gebruikt === 0 || !vorigeScheider) return onduidelijk("Ik begrijp niet goed welk dieet je bedoelt.");
        ontkend = false;
      }
      if (dieet !== "vegetarisch") dieet = isDieet;
      vorigeScheider = false;
      continue;
    }

    let groep: Groep | undefined;
    let gelezen = "";
    for (let n = 3; n >= 1 && !groep; n--) {
      const stuk = tokens.slice(i, i + n);
      if (stuk.length < n || stuk.some((x) => /[,;]/.test(x))) continue;
      groep = namen.get(stuk.map(stam).join(" "));
      if (groep) { gelezen = stuk.join(" "); i += n - 1; }
    }
    if (groep) {
      if (ontkend) {
        gebruikt++;
        dubbelzinnig = false;
        nietWoorden.push(stamZin(gelezen));
        if (groep.label === "vlees") dieet = "vegetarisch";
        else groep.ids.forEach((id) => niet.add(id));
        vorigeGroep = false;
      } else {
        const vorige = wel[wel.length - 1];
        if (ofOpen && vorige) wel[wel.length - 1] = { label: `${vorige.label} of ${groep.label}`, ids: [...new Set([...vorige.ids, ...groep.ids])] };
        else if (!wel.some((g) => g.label === groep.label)) wel.push(groep);
        vorigeGroep = true;
        ofOpen = false;
      }
      vorigeScheider = false;
      continue;
    }
    if (STOPWOORDEN.has(t) && !(t === "klaar" && tijd.max === null)) continue;
    if (ontkend) return onduidelijk(`“${t}” kan ik niet uitsluiten: ik weet niet zeker in welke gerechten het zit.`);
    vorigeScheider = false;
    if (ofOpen) return onduidelijk("“Of” begrijp ik alleen tussen twee ingrediënten.");
    vorigeGroep = false;
    const k = KEUKENS[t] ?? KEUKENS[t.replace(/e$/, "")];
    if (k) {
      if (keuken && keuken !== k) return onduidelijk("Je noemt meer dan één keuken. Kies er één.");
      keuken = k;
    } else if (ZOEKWOORDEN.has(stam(t))) zoek.push(t);
    else nietHerkend.push(t);
  }
  if (ontkend && gebruikt === 0) return onduidelijk("Ik begrijp niet goed wat je níet wilt. Schrijf bijvoorbeeld “zonder ui”.");
  if (ofOpen) return onduidelijk("“Of” begrijp ik alleen tussen twee ingrediënten.");
  // Standaard weigeren: een onbekend woord kan een eis zijn die we niet kunnen controleren.
  if (nietHerkend.length > 0) return onduidelijk(`Deze woorden begrijp ik niet: ${nietHerkend.join(", ")}. Het kan een eis zijn, dus ik toon niets. Noem ingrediënten, een keuken, dieet of maximumtijd.`);
  if (wel.some((g) => g.ids.every((id) => niet.has(id)))) return onduidelijk("Je vraagt om een ingrediënt dat je ook uitsluit.");
  const leeg = dieet === "alles" && tijd.max === null && keuken === null && wel.length === 0 && niet.size === 0 && zoek.length === 0;
  if (leeg)
    return onduidelijk("Noem een ingrediënt, keuken, dieet of maximumtijd.");
  return { soort: "ok", dieet, maxMinuten: tijd.max, keuken, wel, niet: [...niet], nietWoorden, zoek, sfeer: [] };
}

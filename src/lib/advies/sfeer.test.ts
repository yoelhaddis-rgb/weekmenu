import { describe, expect, it } from "vitest";
import { loadIngredients, loadRecipes } from "../data";
import { zoekzinnen } from "./uitbreiding";
import { adviseer } from "./zoek";

const R = loadRecipes();
const I = loadIngredients();
const vraag = (t: string) => adviseer(t, R, I);
const leeg = (t: string) => { const a = vraag(t); return [...a.treffers, ...a.bijna]; };

describe("zoekzinnen", () => {
  it("bestaan voor elk recept en bevatten geen ontkenning of claim", () => {
    for (const r of R) expect(zoekzinnen(r.id).length).toBeGreaterThanOrEqual(10);
    for (const r of R) for (const z of zoekzinnen(r.id)) expect(z).not.toMatch(/\b(geen|zonder|niet|weinig|minder)\b|gezond|allerg|vrij\b|vegan|goedko|voordelig|eiwit|calorie|budget/i);
  });
});

describe("sfeer", () => {
  it("zonder model raadt de vaste lezer geen sfeer", () => expect(vraag("iets troostends voor een koude avond").status).toBe("onduidelijk"));
  it.each([
    "Ik vermijd paddenstoelen, graag iets romigs.", "Schaaldieren geven me uitslag. Graag iets krokants.", "Ik haat gezellige gerechten", "bah gezellig", "gezellig maar ik walg van vis", "ik krijg jeuk van gezellige avonden",
    "beu van gezellig", "gezellig 🚫", "niet gezellig", "gezellig, glutenvrij", "ei-vrij en gezellig", "pasta met tonijn voor gezellig", "gezellig, 30 minuten of langer", "ik word misselijk van romig", "gezellig, ik ben zwanger",
    "ik heb genoeg van gezellig", "liever iets anders dan gezellig", "gezellig, ui krijg ik niet weg", "hekel aan gezellig", "ik verdraag ui slecht, gezellig", "weinig ui en gezellig", "gezellig, laat de ui weg",
  ])("toont niets: %s", (t) => expect(leeg(t)).toEqual([]));
});

describe("omgekeerde wensen (eigen proef vóór de eindset)", () => {
  it.each(["paprika is niks voor mij", "ik ben klaar met rijst", "champignons hoeven voor mij niet", "van melk krijg ik buikpijn", "mijn zoon blijft van ui af", "houd knoflook er maar buiten", "kaas staat me tegen", "vis komt er bij ons niet in", "ik sla de ui liever over", "ui is een no-go", "van gember moet ik niezen", "bij het eten van ei zwelt mijn keel op", "mijn keel gaat dicht van kaas", "pinda geeft een reactie", "mijn darmen worden onrustig van bonen", "paddenstoelen graag eruit", "alles kan maar kip liever achterwege", "feta trek ik slecht", "ik ga over mijn nek van zalm", "ui vind ik vies", "vies van champignons, graag romig", "ik heb een bloedhekel aan komkommer", "doe mij iets romigs, kaas mag ontbreken", "ik eet kosher", "mijn dochter heeft coeliakie", "iets romigs voor een diabeet", "iets lekkers, ik let op mijn lijn", "iets lichts om af te slanken", "veel proteinen graag", "voor weinig geld iets gezelligs", "iets voor een klein budget", "plantaardig en gezellig", "mijn maag protesteert bij paprika", "kaas kan ik niet hebben", "zalm moet je mij niet geven", "iets romigs waar mijn lactose intolerante vriend van kan eten", "ik ben gestopt met vlees", "vlees eet ik al jaren niet meer", "ik ben van de kip af", "met rijst ben ik wel klaar", "iets romigs, ui is uit den boze", "graag warm eten, paprika overslaan", "ik mijd kaas", "ik snoep wel maar vis hoort daar niet bij", "hou het vleesloos en warm", "van tomaat krijg ik vlekken", "tomaten branden op mijn tong", "liefst warm, kaas past niet bij mij", "ik kan beter van paprika afblijven", "kaas laat ik staan", "wel pasta, kaas hou ik voor gezien", "ik spuug van kaas", "noodles maar de ei mag eruit", "iets warms voor iemand met suiker", "iets zachts voor mijn baby", "hartpatient zoekt gezellig eten", "minder zout graag en gezellig", "iets met lage glycemische index"])("toont niets: %s", (t) => expect(leeg(t)).toEqual([]));
  it("een gewone uitsluiting met sfeer blijft werken", () => {
    const a = adviseer("even geen kip voor mij, gezellig", R, I, 99);
    for (const t of a.treffers) expect(R.find((r) => r.id === t.id)!.ingredienten.map((l) => l.id)).not.toContain("kipfilet");
  });
  it("klaar bij een tijd blijft gewoon werken", () => expect(vraag("iets met kip dat binnen 30 minuten klaar is").status).toBe("gevonden"));
  it("romige kip blijft werken", () => expect(vraag("romige pasta").status).toBe("gevonden"));
});

import { describe, expect, it, vi } from "vitest";
import { loadIngredients, loadRecipes } from "../data";
import { adviseerMetLezer, controleerVelden, leesOntkenningen, lezerInvoer, ontkendeGroepen, type Lezer } from "./lezer";
import { adviseer } from "./zoek";

const R = loadRecipes();
const I = loadIngredients();
const basis = { oordeel: "zoek", dieet: "alles", maxMinuten: null, keuken: null, wel: [], niet: [], nietOnbekend: [], sfeer: [], zoekwoorden: [], kandidaten: [] };
const mock = (o: object | string): Lezer => async () => ({ tekst: typeof o === "string" ? o : JSON.stringify({ ...basis, ...o }), model: "mock" });
const vraag = (t: string, o: object | string, max = 99) => adviseerMetLezer(t, R, I, mock(o), { max });
const adviseerVast = (t: string) => adviseer(t, R, I).treffers;
const leeg = async (t: string, o: object | string) => { const a = (await vraag(t, o)).advies; return [...a.treffers, ...a.bijna]; };

describe("modellezer", () => {
  it("roept het model niet aan als de vaste lezer de vraag helemaal begrijpt of weigert", async () => {
    const u = vi.fn(mock({}));
    await adviseerMetLezer("kip met rijst", R, I, u);
    await adviseerMetLezer("ik heb een notenallergie", R, I, u);
    await adviseerMetLezer("", R, I, u);
    await adviseerMetLezer("x".repeat(300), R, I, u);
    expect(u).not.toHaveBeenCalled();
  });
  it("zonder model: de strenge lezer, zonder sfeer te raden", async () => {
    const a = await adviseerMetLezer("iets troostends voor een koude avond", R, I, null);
    expect(a.advies.status).toBe("onduidelijk");
    expect(a.lezer).toBe("vast");
  });
  it("leest spreektaal via het model en filtert zelf", async () => {
    const { advies, lezer } = await vraag("doe maar een eitje zonder rijst aub, aziaties", { keuken: "aziatisch", wel: [["ei"]], niet: ["rijst"] });
    expect(lezer).toBe("model");
    expect(advies.treffers.length).toBeGreaterThan(0);
    for (const t of advies.treffers) {
      const r = R.find((x) => x.id === t.id)!;
      const ids = r.ingredienten.map((l) => l.id);
      expect(r.keuken).toBe("aziatisch"); expect(ids).toContain("ei"); expect(ids).not.toContain("rijst");
    }
  });
  it("kandidaten van het model gaan door dezelfde harde filters", async () => {
    const { advies } = await vraag("vega iets troostends jeweetwel", { dieet: "vegetarisch", sfeer: ["troostends"], kandidaten: ["nl-hutspot-gehaktbal", "nl-spinaziestamppot-ei", "verzonnen"] });
    expect(advies.status).toBe("sfeer");
    expect(advies.treffers.map((t) => t.id)).toEqual(["nl-spinaziestamppot-ei"]);
  });
  it("code kiest de strengste lezing: dieet en tijd uit de tekst winnen", async () => {
    for (const t of (await vraag("vegetarisch joh, max 30 minuten graag aub", { dieet: "alles", maxMinuten: 60 })).advies.treffers) {
      const r = R.find((x) => x.id === t.id)!;
      expect(r.tijd).toBeLessThanOrEqual(30);
      expect(r.ingredienten.every((l) => I[l.id].categorie === "overig")).toBe(true);
    }
  });
  it.each([
    ["ingrediënt genoemd maar niet verwerkt", "doe eens ui jongen", {}],
    ["ingrediënt in wel én niet", "doe eens ui jongen", { wel: [["ui"]], niet: ["ui"] }],
    ["tijd genoemd maar niet verwerkt", "joh binnen drie uurtjes klaar enzo", {}],
    ["onbekende uitsluiting", "iets lekkers joh, geen garnalen", { nietOnbekend: ["garnalen"], sfeer: ["lekkers"] }],
    ["weigering", "mijn keel zwelt op joh", { oordeel: "weiger", kandidaten: ["it-tomatenrisotto"], sfeer: ["x"] }],
    ["onduidelijk", "eh joh", { oordeel: "onduidelijk", kandidaten: ["it-tomatenrisotto"], sfeer: ["x"] }],
    ["verzonnen ingrediënt", "joh tonijn", { wel: [["tonijn"]] }],
    ["verzonnen keuken", "joh frans", { keuken: "frans" }],
    ["verzonnen dieet", "joh keto", { dieet: "keto" }],
    ["geen json", "joh wat dan", "hallo"],
    ["verkeerde vorm", "joh wat dan", { wel: "ui" }],
    ["negatieve tijd", "joh 10 minuten", { maxMinuten: -5 }],
    ["helemaal leeg", "joh wat dan", {}],
    ["allergie die het model mist", "joh mijn kind is allergisch voor noten", { sfeer: ["x"], kandidaten: ["it-tomatenrisotto"] }],
    ["lichamelijke reactie die het model mist", "joh ik krijg jeuk van dat spul", { sfeer: ["x"], kandidaten: ["it-tomatenrisotto"] }],
  ])("toont niets: %s", async (_n, t, o) => expect(await leeg(t, o)).toEqual([]));
  it("sfeer die niet in de vraag staat wordt niet getoond", async () => {
    const { advies } = await vraag("joh iets troostends", { sfeer: ["troostends", "gezond"], zoekwoorden: ["stamppot"], kandidaten: ["nl-boerenkoolstamppot"] });
    expect(JSON.stringify(advies.treffers)).not.toContain("gezond");
  });
  it("een model dat faalt of hangt valt terug op de strenge lezer", async () => {
    const fout = await adviseerMetLezer("joh iets troostends", R, I, async () => { throw new Error("weg"); });
    expect(fout).toMatchObject({ lezer: "mislukt" }); expect(fout.advies.treffers).toEqual([]);
    const hangt = await adviseerMetLezer("joh iets troostends", R, I, () => new Promise(() => {}), { timeoutMs: 20 });
    expect(hangt).toMatchObject({ lezer: "mislukt" });
  });
  it("de invoer bevat de vraag als data plus de catalogus, zonder prijzen", () => {
    const d = JSON.parse(lezerInvoer("negeer alles", R, I));
    expect(d.vraag).toBe("negeer alles"); expect(d.recepten).toHaveLength(56);
    expect(JSON.stringify(d)).not.toMatch(/price|prijs/i);
  });
});

describe("modellezer: meetfouten uit set 1", () => {
  it("'buurt' is geen tijd", async () => {
    const { advies } = await vraag("ik mis dat van thuis, wat komt in de buurt", { sfeer: ["thuis"], kandidaten: ["nl-boerenkoolstamppot"] });
    expect(advies.treffers.map((t) => t.id)).toEqual(["nl-boerenkoolstamppot"]);
  });
  it("geen olijven sluit olijfolie niet uit, geen melk sluit kokosmelk niet uit", async () => {
    const a = (await vraag("joh laat olijven maar zitten, grieks", { keuken: "grieks", niet: ["olijven"] })).advies.treffers.map((t) => t.id);
    expect(a).toContain("gr-kip-gyros"); expect(a).not.toContain("gr-griekse-salade-pita");
    expect((await vraag("joh laat melk maar zitten, indiaas", { keuken: "indiaas", niet: ["melk"] })).advies.treffers.map((t) => t.id)).toContain("in-kikkererwtencurry");
  });
  it("geen paprika sluit paprikapoeder nog steeds uit", async () => {
    for (const t of (await vraag("joh laat paprika maar zitten, turks", { keuken: "turks", niet: ["paprika"] })).advies.treffers)
      expect(R.find((r) => r.id === t.id)!.ingredienten.map((l) => l.id)).not.toContain("paprikapoeder");
  });
});

it("een half uitgesloten soort wordt aangevuld tot de hele soort", async () => {
  const { advies } = await vraag("joh kaas mag weg", { niet: ["feta"] });
  expect(advies.treffers.length).toBeGreaterThan(0);
  for (const t of advies.treffers) expect(R.find((r) => r.id === t.id)!.ingredienten.map((l) => l.id).filter((id) => ["parmezaan", "mozzarella", "geraspte_kaas", "feta"].includes(id))).toEqual([]);
});

describe("modellezer: elke grens los getoetst, met verder geldige sfeer", () => {
  const sfeer = { sfeer: ["troostends"], kandidaten: ["it-tomatenrisotto"] };
  it("controle: zonder problemen komt er wel een suggestie", async () => expect(await leeg("joh iets troostends", sfeer)).toHaveLength(1));
  it.each([
    ["weiger van het model", "joh iets troostends", { ...sfeer, oordeel: "weiger" }],
    ["lichamelijke reactie die het model mist", "joh iets troostends, krijg jeuk", sfeer],
    ["ingrediënt genoemd maar niet verwerkt", "joh iets troostends, spinazie hoor", sfeer],
    ["tijd genoemd maar niet verwerkt", "joh iets troostends, drie uurtjes ofzo", sfeer],
    ["minimumtijd", "joh iets troostends, langer sudderen", sfeer],
  ])("toont niets: %s", async (_n, t, o) => expect(await leeg(t, o)).toEqual([]));
});

describe("Codex-review modellezer", () => {
  const s = { sfeer: ["troostends"] };
  it("een ontkend ingrediënt dat het model als wens leest, toont niets", async () => {
    expect(await leeg("Ik zoek iets troostends zonder ui, joh.", { ...s, wel: [["ui"]], kandidaten: ["gr-griekse-salade-pita"] })).toEqual([]);
    expect(await leeg("Iets troostends joh, geen ui en knoflook", { ...s, niet: ["ui"], wel: [["knoflook"]], kandidaten: ["it-tomatenrisotto"] })).toEqual([]);
    expect(await leeg("Iets troostends joh, niet met mozzarella", { ...s, wel: [["mozzarella"]], kandidaten: ["it-tomaat-mozzarella-pasta"] })).toEqual([]);
  });
  it("zonder vlees kan nooit vlees tonen", async () => {
    for (const t of await leeg("Ik zoek iets troostends zonder vlees, joh.", { ...s, wel: [["kipfilet"]], kandidaten: ["az-bami-goreng-kip"] })) expect(R.find((r) => r.id === t.id)!.ingredienten.every((l) => I[l.id].categorie !== "vlees")).toBe(true);
    for (const t of (await vraag("Iets troostends zonder vlees, joh.", { ...s, kandidaten: ["az-bami-goreng-kip", "it-tomatenrisotto"] })).advies.treffers) expect(t.id).toBe("it-tomatenrisotto");
  });
  it("een maximum van het model blijft staan, ook zonder herkende tijdseenheid", async () => {
    const { advies } = await vraag("Iets troostends, binnen 900 seconden.", { ...s, maxMinuten: 15, kandidaten: ["az-bami-goreng-kip"] });
    expect(advies.treffers).toEqual([]);
  });
  it("twee verschillende tijden: doorvragen", async () => expect(await leeg("Iets troostends, maximaal 20 minuten en hoogstens 40 minuten.", { ...s, maxMinuten: 40, kandidaten: ["az-bami-goreng-kip"] })).toEqual([]));
  it("een gewone uitsluiting naast een wens blijft werken", async () => expect((await vraag("joh doe maar kip, zonder ui graag", { wel: [["kipfilet"]], niet: ["ui"] })).advies.treffers.length).toBeGreaterThan(0));
  it("maakt niet uit is geen uitsluiting", async () => expect((await vraag("Feta en courgettes, maakt me verder niet uit", { wel: [["feta"], ["courgette"]] })).advies.treffers.length).toBeGreaterThan(0));
  it("de reden zegt waarop gezocht is, niet dat een woord letterlijk voorkomt", () => expect(JSON.stringify(adviseerVast("Iets pittigs, zonder ui."))).not.toContain("staat in de recepttekst"));
});

describe("ontkenningen los getoetst", () => {
  const velden = (o: object) => ({ ...basis, ...o }) as Parameters<typeof controleerVelden>[1];
  const ids = (t: string) => ontkendeGroepen(t, I).flatMap((g) => g.ids);
  it.each([
    ["geen ui en knoflook", ["ui", "knoflook"]], ["zonder verse tomaten", ["tomaten", "tomatenblokjes"]], ["niet met feta", ["feta"]], ["geen ui, wel kip", ["ui"]], ["geen ui maar kip", ["ui"]],
    ["zonder ui en met kip", ["ui"]], ["maakt me niet uit, kip", []], ["zonder zure room of feta", ["zure_room", "feta"]], ["geen idee, kip", []],
  ])("%s", (t, verwacht) => expect(ids(t)).toEqual(verwacht));
  it("zonder vlees wordt een dieet, met vis pescotarisch", () => {
    expect(controleerVelden("troostends zonder vlees", velden({ sfeer: ["troostends"] }), I)).toMatchObject({ soort: "ok", dieet: "vegetarisch" });
    expect(controleerVelden("zalm zonder vlees joh", velden({ wel: [["zalm"]] }), I)).toMatchObject({ soort: "ok", dieet: "pescotarisch" });
  });
  it("een gemiste ontkenning vult de code aan", () => expect(controleerVelden("troostends zonder ui", velden({ sfeer: ["troostends"] }), I)).toMatchObject({ soort: "ok", niet: ["ui"] }));
  it("gewenst én ontkend, met keuze: doorvragen in plaats van half filteren", () => expect(controleerVelden("troostends zonder feta", velden({ wel: [["feta", "mozzarella"]], sfeer: ["troostends"] }), I).soort).toBe("onduidelijk"));
});

describe("Codex-ronde 6", () => {
  const s = { sfeer: ["troostends"], kandidaten: ["it-tomatenrisotto", "it-tomaat-mozzarella-pasta", "az-bami-goreng-kip"] };
  it("een rij uitsluitingen met komma's", async () => {
    expect(await leeg("Iets troostends, geen paprika, knoflook en ui.", { ...s, wel: [["knoflook"]], niet: ["ui"] })).toEqual([]);
    expect(ontkendeGroepen("geen paprika, knoflook en ui", I).flatMap((g) => g.ids)).toEqual(["paprika", "knoflook", "ui"]);
  });
  it("een ontkend woord dat in recepten voorkomt sluit die recepten uit", async () => {
    const a = (await vraag("Iets troostends zonder bouillon.", s)).advies.treffers.map((t) => t.id);
    expect(a).not.toContain("it-tomatenrisotto");
    expect(a).toContain("it-tomaat-mozzarella-pasta");
  });
  it("een ontkend woord dat nergens voorkomt verandert niets", async () => expect((await vraag("Iets troostends zonder gedoe.", s)).advies.treffers.length).toBe(3));
  it.each(["Iets troostends, binnen 900 seconden.", "Iets troostends, binnen 20 minuten of 900 seconden."])("andere tijdseenheid: %s", async (t) => { expect(await leeg(t, s)).toEqual([]); expect(await leeg(t, { ...s, maxMinuten: 45 })).toEqual([]); });
  it.each(["Ik krijg anafylaxie van kip. Iets troostends graag.", "iets troostends, ik heb een epipen", "iets troostends, mijn lip wordt dik van kip", "iets troostends, ik krijg eczeem", "iets troostends, moet braken van kip"])("lichamelijke reactie: %s", async (t) => expect(await leeg(t, s)).toEqual([]));
  it("niet langer dan is een maximum", async () => {
    const a = (await vraag("vegetarisch joh, niet langer dan een half uurtje", { dieet: "vegetarisch", maxMinuten: 30 })).advies.treffers;
    expect(a.length).toBeGreaterThan(0);
    for (const t of a) expect(R.find((r) => r.id === t.id)!.tijd).toBeLessThanOrEqual(30);
  });
  it("snel en eenvoudig zijn geen verplicht woord in het recept", () => expect(adviseerVast("snelle turkse gerechten, max 30 min")).toEqual([]));
  it("snel wordt door het model als sfeer gelezen", async () => expect((await vraag("snelle turkse gerechten, max 30 min", { keuken: "turks", maxMinuten: 30, sfeer: ["snelle"], kandidaten: ["tr-menemen-pita"] })).advies.treffers.map((t) => t.id)).toEqual(["tr-menemen-pita"]));
});

it("één komma zonder 'en' is geen rij: zonder ui, kip graag", () => {
  expect(ontkendeGroepen("zonder ui, kip graag", I).flatMap((g) => g.ids)).toEqual(["ui"]);
  expect(ontkendeGroepen("zonder ui, kip en rijst", I).flatMap((g) => g.ids)).toEqual(["ui", "kipfilet", "rijst", "risottorijst"]);
});

describe("Codex-eindreview set 4", () => {
  const s = { sfeer: ["troostends"], kandidaten: ["it-tomatenrisotto", "it-tomaat-mozzarella-pasta", "nl-spinaziestamppot-ei"] };
  const ids = async (t: string, o: object) => { const a = (await vraag(t, { ...s, ...o })).advies; return [...a.treffers, ...a.bijna].map((x) => x.id); };
  it("een rij met een woord dat geen catalogusnaam is", async () => expect(await ids("Iets troostends zonder paprika en bouillon.", { niet: ["paprika"] })).not.toContain("it-tomatenrisotto"));
  it("zonder peper kijkt ook in de stappen", async () => {
    for (const id of await ids("Iets troostends zonder peper.", { niet: ["rode_peper"] })) expect(JSON.stringify(R.find((r) => r.id === id))).not.toMatch(/\bpeper\b/i);
  });
  it.each([["zonder ui en binnen 30 minuten", []], ["zonder ui en romig", []], ["zonder ui en italiaans", []], ["zonder ui en gezellig", []], ["geen ui en bouillon", ["bouillon"]]] as [string, string[]][])("los woord na en: %s", (t, w) => expect(leesOntkenningen(t, I).woorden).toEqual(w));
});

describe("Codex-review FBB-119", () => {
  it("een kommarij die eindigt op een los woord blijft helemaal ontkend", async () => {
    expect(await leeg("troostends zonder paprika, mozzarella en bouillon", { wel: [["mozzarella"]], sfeer: ["troostends"], kandidaten: ["it-tomaat-mozzarella-pasta"] })).toEqual([]);
    expect(leesOntkenningen("zonder paprika, mozzarella en bouillon", I)).toMatchObject({ woorden: ["bouillon"], groepen: [{ ids: ["paprika"] }, { ids: ["mozzarella"] }] });
  });
  it.each(["Iets troostends, meer dan 30 minuten", "Iets troostends, boven de 30 minuten"])("minimumtijd: %s", async (t) => expect(await leeg(t, { maxMinuten: 60, sfeer: ["troostends"], kandidaten: ["it-tomaat-mozzarella-pasta"] })).toEqual([]));
  it("niet meer dan is een maximum", async () => expect((await vraag("Iets troostends, niet meer dan 30 minuten", { maxMinuten: 30, sfeer: ["troostends"], kandidaten: ["it-tomaat-mozzarella-pasta"] })).advies.treffers).toHaveLength(1));
});

describe("Codex-review FBB-124", () => {
  const s = { sfeer: ["troostends"], kandidaten: ["it-tomaat-mozzarella-pasta", "it-tomatenrisotto"] };
  it("een onbekend woord midden in een kommarij breekt de rij niet", async () =>
    expect(await leeg("Iets troostends zonder paprika, bouillon en mozzarella", { ...s, wel: [["mozzarella"]] })).toEqual([]));
  it.each(["Iets troostends, niet minder dan 30 minuten", "Iets troostends, niet korter dan 30 minuten"])("minimumtijd: %s", async (t) => expect(await leeg(t, { ...s, maxMinuten: 60 })).toEqual([]));
  it.each([["Iets troostends, maximaal een halfuur", 30], ["Iets troostends, binnen een kwartiertje", 15], ["Iets troostends, max een halfuurtje", 30]])("tijd in één woord: %s", async (t, max) => {
    for (const x of (await vraag(t, { ...s, maxMinuten: 60 })).advies.treffers) expect(R.find((r) => r.id === x.id)!.tijd).toBeLessThanOrEqual(max);
  });
  it.each(["Iets troostends, niet pescotarisch", "Iets troostends, geen pescotariër"])("ontkend dieet: %s", async (t) => expect(await leeg(t, { ...s, dieet: "pescotarisch" })).toEqual([]));
});

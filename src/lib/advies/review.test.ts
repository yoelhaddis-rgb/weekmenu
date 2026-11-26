import { describe, expect, it } from "vitest";
import { loadIngredients, loadRecipes } from "../data";
import { claudeCli, modelVerboden } from "./model";
import { adviseer } from "./zoek";

const R = loadRecipes();
const I = loadIngredients();
const vraag = (t: string) => adviseer(t, R, I);

describe("Codex-review FBB-74", () => {
  it.each([
    "Ei-vrij, graag Aziatisch", "Ei-vrij, graag Mexicaans", "Sojavrij, graag nasi goreng", "Ik kan slecht tegen melk", "Ik verdraag geen melk",
    "Ik vermijd ui, graag kip", "Kip, maximaal 30 seconden", "Graag 30 minuten of langer, vegetarisch", "Pasta met tonijn", "min 30 minuten vegetarisch",
    "kip met weinig ui", "vlees noch vis", "ui noch knoflook, graag kip", "vegetarisch of met kip", "kip, liever niet", "ui lust ik niet, graag kip", "kip maar rijst liever weglaten", "grieks of kip", "kip of vegetarisch met rijst", "kip of grieks met rijst", "kip of",
  ])("toont geen enkel recept bij een niet volledig gelezen vraag: %s", (t) => {
    const a = vraag(t);
    expect(["onduidelijk", "niet-ondersteund"]).toContain(a.status);
    expect([...a.treffers, ...a.bijna]).toEqual([]);
  });
  it.each(["Ik ben pescetariër, graag rijst", "pescotariër met rijst", "pescetarisch met rijst"])("leest pescotarisch: %s", (t) => expect(vraag(t).vraag).toMatchObject({ dieet: "pescotarisch" }));
  it.each([["Mexicaanse kip uit de oven", "mexicaans"], ["Turkse kip", "turks"], ["Griekse kip", "grieks"], ["Indiase kip", "indiaas"], ["Italiaanse kip", "italiaans"], ["Aziatische kip", "aziatisch"], ["Nederlandse kip", "nederlands"]])(
    "verbogen keuken is ook hard: %s", (t, k) => {
      expect(vraag(t).vraag).toMatchObject({ keuken: k });
      for (const x of vraag(t).treffers) expect(R.find((r) => r.id === x.id)!.keuken).toBe(k);
    });
  it("griekse yoghurt blijft een ingrediënt", () => expect(vraag("kip met griekse yoghurt").vraag).toMatchObject({ keuken: null }));
  it("een uitgesloten woord mag ook niet in naam, beschrijving of stappen staan", () => {
    const a = adviseer("Kip zonder peper", R, I, 99);
    for (const x of [...a.treffers, ...a.bijna]) expect(JSON.stringify(R.find((r) => r.id === x.id))).not.toMatch(/\bpeper\b/i);
  });
  it("of tussen ingrediënten is één keuzegroep", () => expect(adviseer("Kip met broccoli of paprika", R, I, 99).treffers.map((t) => t.id)).toContain("mx-kip-fajitas"));
  it("het modelproces weigert zelf in productie of op Vercel", async () => {
    expect(modelVerboden({ NODE_ENV: "production" })).toBe(true);
    expect(modelVerboden({ VERCEL: "1" })).toBe(true);
    expect(modelVerboden({ NODE_ENV: "development" })).toBe(false);
    const oud = process.env.VERCEL;
    process.env.VERCEL = "1";
    try { await expect(claudeCli("{}", new AbortController().signal)).rejects.toThrow("niet toegestaan"); }
    finally { if (oud === undefined) delete process.env.VERCEL; else process.env.VERCEL = oud; }
  });
});

describe("Codex-herreview FBB-74", () => {
  it.each([
    "Kip, geen ui of ook maar iets met knoflook", "Kip, geen ui of iets met knoflook", "geen ui maar iets van knoflook", "Kip 🚫 ui", "Kip, < 30 minuten", "Kip met paprika en broccoli, ≥ 35 minuten",
    "Kip, maximaal 30″", "kip -ui", "kip !ui", "kip ≠ ui", "kip (ui)", "kip ❌ui", "kip \u2212ui", "kip/ui", "kip ~ui", "kip, maximaal 30'", "kip × ui", "kip -30 minuten", "kip\u200bui", "kip min ui",
  ])("onbekende tekens of een dubbelzinnige ontkenning tonen niets: %s", (t) => {
    const a = vraag(t);
    expect(a.status).toBe("onduidelijk");
    expect([...a.treffers, ...a.bijna]).toEqual([]);
  });
  it("gewone leestekens blijven werken", () => {
    expect(vraag("Heb je iets met kip? Graag zonder ui!").vraag).toMatchObject({ soort: "ok", niet: ["ui"] });
    expect(vraag("Geen ui. Graag kip.").vraag).toMatchObject({ soort: "ok", niet: ["ui"], wel: [{ label: "kip" }] });
    expect(vraag("kip zonder ui, maar met rijst, max. 40 min.").vraag).toMatchObject({ soort: "ok", niet: ["ui"], maxMinuten: 40 });
    expect(vraag("één gerecht met crème, kip").status).toBe("onduidelijk");
  });
});

describe("Codex-eindreview FBB-74", () => {
  it.each([["Ik kan geen paprika hebben, graag soep", /paprika/i], ["kip zonder komijn", /komijn/i], ["kip zonder kokosmelk", /kokosmelk/i]])("een uitsluiting geldt ook voor samenstellingen: %s", (t, re) => {
    const a = adviseer(t, R, I, 99);
    for (const x of [...a.treffers, ...a.bijna]) expect(JSON.stringify(R.find((r) => r.id === x.id))).not.toMatch(re);
  });
  it("een korte uitsluiting blijft een heel woord: zonder ui raakt niet 'uit'", () => expect(adviseer("zonder ui", R, I, 99).treffers.length).toBeGreaterThan(5));
  it("een bijna-treffer boven de tijd staat nooit bij de treffers en noemt de overschrijding", () => {
    const a = vraag("Ik heb maar 10 minuten");
    expect(a.treffers).toEqual([]);
    for (const b of a.bijna) expect(b.mist[0]).toMatch(/^duurt \d+ minuten in plaats van hoogstens 10$/);
  });
});

it("uiterlijk is een maximum", () => expect(vraag("kip, uiterlijk 35 minuten, geen rijst").vraag).toMatchObject({ soort: "ok", maxMinuten: 35, niet: expect.arrayContaining(["rijst"]) }));

describe("Codex-ronde 4 FBB-74", () => {
  it.each([
    "Ik vermijd paddenstoelen, graag iets romigs.", "Schaaldieren geven me uitslag. Graag iets krokants.", "Frisse salade graag, maximaal een halfuur", "Ik krijg jeuk van kruidige gerechten",
    "Liever iets anders dan gegratineerd", "Ik haat gegratineerd", "Alles behalve gegratineerd", "Bah, gegratineerd", "weinig kruiden, gegratineerd", "goudbruin maar kruiden weglaten", "Ik word misselijk van koele saus", "minder gegratineerd",
  ])("een vage of afwijzende vraag toont niets: %s", (t) => {
    const a = vraag(t);
    expect([...a.treffers, ...a.bijna]).toEqual([]);
  });
  it("elk herkend zoekwoord is verplicht bij treffers", () => {
    const a = adviseer("Graag een pittige curry", R, I, 99);
    expect(a.treffers.length).toBeGreaterThan(0);
    for (const t of a.treffers) expect(t.id).toMatch(/curry/);
  });
  it("samenstellingen op het eind tellen: kikkererwtencurry is een curry, currypoeder niet", () => {
    const ids = adviseer("curry", R, I, 99).treffers.map((t) => t.id);
    expect(ids).toContain("in-kikkererwtencurry");
    expect(ids).not.toContain("in-gehakt-keema");
  });
});

it("een samenstelling alleen in de naam telt ook", () => {
  const r = { ...R[0], id: "x", naam: "Linzencurry", beschrijving: "Met rijst.", stappen: [] };
  expect(adviseer("curry", [r], I).treffers.map((t) => t.id)).toEqual(["x"]);
});

describe("Codex-ronde 5 FBB-74", () => {
  it("een korte stam telt ook in een samenstelling: saus in melksaus", () => expect(adviseer("Ik wil saus met champignons, melk en geraspte kaas", R, I).treffers.map((t) => t.id)).toContain("nl-champignon-kaas-oven"));
  it("een zoekwoord wordt als woordtreffer benoemd, niet als bewezen eigenschap", () => {
    const [t] = vraag("graag een warme salade").treffers;
    expect(t.redenen).toContainEqual({ bron: "recepttekst", tekst: "gevonden in de recepttekst op “warme” en “salade” (of een vorm daarvan)" });
    expect(vraag("kip met rijst").treffers[0].redenen.every((r) => r.bron !== "recepttekst")).toBe(true);
  });
});

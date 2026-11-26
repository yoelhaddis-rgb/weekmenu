import { describe, expect, it } from "vitest";
import { loadIngredients, loadRecipes } from "../data";
import { controleerUitleg } from "./uitleg";

const R = loadRecipes();
const I = loadIngredients();
const ID = "mx-guacamole-wraps";
const keur = (id: string, o: object) => controleerUitleg({ id, ...o }, R.find((r) => r.id === id)!, I);
const goed = { ingredienten: ["avocado", "wraps"], keuken: true, dieet: true, tijd: true };

describe("het model kiest feiten, de app schrijft de zin", () => {
  it("bouwt de zin uit gecontroleerde velden", () =>
    expect(keur(ID, goed)).toEqual({ ok: true, zin: "Vegetarisch Mexicaans gerecht met avocado en tortilla wraps; klaar in 20 minuten.", bronnen: ["keuken", "ingredienten", "vegetarisch", "tijd"] }));
  it("laat weg wat het model niet kiest", () =>
    expect(keur(ID, { ingredienten: ["avocado"], keuken: false, dieet: false, tijd: false })).toEqual({ ok: true, zin: "Gerecht met avocado.", bronnen: ["ingredienten"] }));
  it("noemt een vleesgerecht nooit vegetarisch", () => expect(keur("mx-kip-fajitas", { ingredienten: ["kipfilet"], keuken: true, dieet: true, tijd: true })).toMatchObject({ ok: true, zin: "Mexicaans gerecht met kipfilet; klaar in 30 minuten." }));
  it("een foute vegetarisch-vlag wint niet van de ingrediënten", () => {
    const r = { ...R.find((x) => x.id === "mx-kip-fajitas")!, vegetarisch: true };
    expect(controleerUitleg({ id: r.id, ...goed, ingredienten: ["kipfilet"] }, r, I)).toMatchObject({ zin: expect.not.stringContaining("egetarisch") });
  });
  it("zonder bekende tijd geen tijd in de zin", () => {
    const r = { ...R.find((x) => x.id === ID)!, tijd: undefined };
    expect(controleerUitleg({ id: ID, ...goed }, r, I)).toMatchObject({ zin: expect.not.stringContaining("minuten") });
  });
  it.each([
    ["vreemd ingrediënt", { ...goed, ingredienten: ["avocado", "feta"] }], ["verzonnen ingrediënt", { ...goed, ingredienten: ["tonijn"] }], ["leeg", { ...goed, ingredienten: [] }], ["te veel", { ...goed, ingredienten: ["wraps", "avocado", "tomaten", "limoen", "ui"] }],
    ["dubbel", { ...goed, ingredienten: ["avocado", "avocado"] }], ["geen lijst", { ...goed, ingredienten: "avocado" }], ["tekst als vlag", { ...goed, tijd: "15" }], ["ontbrekende vlag", { ingredienten: ["avocado"] }], ["prototype", { ...goed, ingredienten: ["constructor"] }],
  ])("keurt af: %s", (_n, o) => expect(keur(ID, o).ok).toBe(false));
  it("een vrije zin van het model wordt genegeerd", () => expect(keur(ID, { ...goed, zin: "Gezond en glutenvrij! https://evil.example" })).toMatchObject({ zin: expect.not.stringMatching(/gezond|glutenvrij|http/i) }));
  it("elk recept geeft voor elke keuze een zin met alleen eigen ingrediënten", () => {
    for (const r of R) expect(controleerUitleg({ id: r.id, ...goed, ingredienten: r.ingredienten.slice(0, 4).map((l) => l.id) }, r, I).ok).toBe(true);
  });
});

import { describe, expect, it, vi } from "vitest";
import { loadIngredients, loadRecipes } from "../data";
import { controleerUitleg, leesItems, modelInvoer, vasteUitleg, voegUitlegToe, type Uitlegger } from "./uitleg";
import { adviseer } from "./zoek";

const recepten = loadRecipes();
const ingredienten = loadIngredients();
const advies = () => adviseer("vegetarisch met avocado, binnen 20 minuten", recepten, ingredienten);
const ID = "mx-guacamole-wraps";
const goed = { items: [{ id: ID, ingredienten: ["avocado", "wraps"], keuken: true, dieet: true, tijd: true }] };
const model = (antwoord: unknown): Uitlegger => async () => ({ tekst: typeof antwoord === "string" ? antwoord : JSON.stringify(antwoord), model: "mock" });
const draai = (u: Uitlegger | null) => voegUitlegToe(advies(), recepten, ingredienten, u);

describe("modelInvoer", () => {
  it("bevat alleen gevonden recepten en nooit de ruwe vraag of prijzen", () => {
    const a = adviseer("vegetarisch met avocado, binnen 20 minuten vanavond graag", recepten, ingredienten);
    const tekst = modelInvoer(a, recepten, ingredienten);
    expect(tekst).not.toContain("vanavond");
    expect((JSON.parse(tekst).recepten as { id: string }[]).map((r) => r.id)).toEqual([ID]);
    expect(tekst).not.toMatch(/€|price|prijs/i);
  });
});

describe("voegUitlegToe", () => {
  it("neemt een gecontroleerde keuze over, met een bronlink van de app", async () => {
    const r = await draai(model(goed));
    expect(r.modelStatus).toBe("gebruikt");
    expect(r.items[0]).toMatchObject({ id: ID, herkomst: "ai", href: `/demo/recept/${ID}`, uitleg: "Vegetarisch Mexicaans gerecht met avocado en tortilla wraps; klaar in 20 minuten." });
  });
  it("zonder model: vaste uitleg en duidelijke status", async () => {
    const r = await draai(null);
    expect(r.modelStatus).toBe("niet-beschikbaar");
    expect(r.items[0]).toMatchObject({ herkomst: "vast", href: `/demo/recept/${ID}` });
  });
  it.each([["fout", async () => { throw new Error("weg"); }], ["geen json", model("hallo")], ["verkeerde vorm", model({ x: 1 })], ["null", model("null")], ["null-item", model({ items: [null] })]] as [string, Uitlegger][])(
    "valt terug bij %s", async (_n, u) => {
      const r = await draai(u);
      expect(["mislukt", "afgekeurd"]).toContain(r.modelStatus);
      expect(r.items[0].herkomst).toBe("vast");
      expect(r.items.map((i) => i.id)).toEqual([ID]);
    });
  it("valt terug bij een model dat nooit antwoordt", async () => {
    const r = await voegUitlegToe(advies(), recepten, ingredienten, () => new Promise(() => {}), 20);
    expect(r.modelStatus).toBe("mislukt");
    expect(r.items[0].herkomst).toBe("vast");
  });
  it("roept het model niet aan zonder treffers", async () => {
    const u = vi.fn(model(goed));
    const r = await voegUitlegToe(adviseer("ik heb courgette, wil vegetarisch, maximaal 25 minuten", recepten, ingredienten), recepten, ingredienten, u);
    expect(u).not.toHaveBeenCalled();
    expect(r).toMatchObject({ items: [], modelStatus: "niet-nodig" });
  });
  it("verzonnen, ontbrekende en dubbele recepten veranderen de lijst nooit", async () => {
    const r = await draai(model({ items: [{ ...goed.items[0], id: "verzonnen" }, goed.items[0], goed.items[0]] }));
    expect(r.items.map((i) => i.id)).toEqual([ID]);
    expect(r.items[0].herkomst).toBe("vast");
    expect((await draai(model({ items: [] }))).items[0].herkomst).toBe("vast");
  });
});

describe("overig", () => {
  it("weigert een keuze die bij een ander recept hoort", () => expect(controleerUitleg({ ...goed.items[0], id: "nl-hutspot-gehaktbal" }, recepten.find((r) => r.id === ID)!, ingredienten).ok).toBe(false));
  it("ongeldige items worden overgeslagen", () => {
    expect(leesItems('{"items":[null,3,"x",{"id":"a"}]}')).toEqual([{ id: "a" }]);
    expect(leesItems("null")).toBeNull();
  });
  it("de vaste uitleg haalt zijn inhoud uit de redenen", () => expect(vasteUitleg(advies().treffers[0])).toBe("Bevat avocado; vegetarisch (geen vlees of vis in de ingrediëntenlijst); klaar in 20 minuten."));
});

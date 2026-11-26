import { describe, expect, it } from "vitest";
import { loadIngredients, loadRecipes } from "../data";
import { allowsRecipe } from "../diet";
import { adviseer } from "./zoek";

const vraag = (t: string) => adviseer(t, loadRecipes(), loadIngredients());

describe("adviseer", () => {
  it("geen resultaat voor courgette + vegetarisch + 25 minuten, met wat er wel kan", () => {
    const a = vraag("ik heb courgette, wil vegetarisch, maximaal 25 minuten");
    expect(a.status).toBe("geen-resultaat");
    expect(a.treffers).toEqual([]);
    expect(a.bijna.map((b) => b.id)).toContain("gr-ovenschotel-aubergine-feta");
    const schotel = a.bijna.find((b) => b.id === "gr-ovenschotel-aubergine-feta")!;
    expect(schotel.mist).toEqual(["duurt 55 minuten in plaats van hoogstens 25"]);
  });
  it("bijna-treffers breken nooit het dieet of een uitgesloten ingrediënt", () => {
    const ingredients = loadIngredients();
    for (const t of ["ik heb courgette, wil vegetarisch, maximaal 25 minuten", "vegetarisch met kip", "vegetarisch met courgette zonder feta"]) {
      const a = vraag(t);
      expect(a.status).toBe("geen-resultaat");
      for (const b of a.bijna) {
        const r = loadRecipes().find((x) => x.id === b.id)!;
        expect(allowsRecipe(r, ingredients, "vegetarisch", a.vraag.soort === "ok" ? a.vraag.niet : [])).toBe(true);
      }
    }
  });
  it("vindt courgette binnen 35 minuten", () => expect(vraag("ik heb courgette, hoogstens 35 minuten").treffers.map((t) => t.id)).toEqual(["gr-zalm-citroen-rijst"]));
  it("de maximumtijd is exact: 35 minuten past niet in 34", () => {
    expect(vraag("ik heb courgette, hoogstens 34 minuten").treffers).toEqual([]);
    expect(vraag("ik heb courgette, hoogstens 30 minuten").treffers).toEqual([]);
  });
  it("een bijna-treffer mist precies één wens", () => {
    const a = vraag("vegetarisch met courgette en avocado, hoogstens 20 minuten");
    expect(a.status).toBe("geen-resultaat");
    for (const b of a.bijna) expect(b.mist).toHaveLength(1);
    expect(a.bijna.map((b) => b.id)).toEqual(["mx-guacamole-wraps"]);
  });
  it("een recept zonder tijd voldoet niet aan een maximumtijd", () => {
    const recepten = loadRecipes().map((r) => ({ ...r, tijd: undefined }));
    expect(adviseer("kip, max 60 minuten", recepten, loadIngredients()).treffers).toEqual([]);
  });
  it("de afgeleide categorie wint van een foute vegetarisch-vlag", () => {
    const recepten = loadRecipes().map((r) => ({ ...r, vegetarisch: true }));
    for (const t of adviseer("vegetarisch", recepten, loadIngredients(), 99).treffers)
      expect(allowsRecipe(recepten.find((r) => r.id === t.id)!, loadIngredients(), "vegetarisch")).toBe(true);
  });
  it("een vlag die niet-vegetarisch zegt sluit ook uit", () => {
    const recepten = loadRecipes().map((r) => ({ ...r, vegetarisch: false }));
    expect(adviseer("vegetarisch", recepten, loadIngredients()).treffers).toEqual([]);
  });
  it("noemt per treffer de reden met bronveld, uit de brondata", () => {
    const [t] = vraag("vegetarisch met avocado, binnen 20 minuten").treffers;
    expect(t.redenen).toEqual([
      { bron: "ingredienten", tekst: "bevat avocado" },
      { bron: "vegetarisch", tekst: "vegetarisch (geen vlees of vis in de ingrediëntenlijst)" },
      { bron: "tijd", tekst: "klaar in 20 minuten" },
    ]);
  });
  it("een keuken is een harde eis", () => {
    const a = vraag("vegetarisch turks gerecht");
    expect(a.treffers.length).toBeGreaterThan(0);
    for (const t of a.treffers) expect(t.id.startsWith("tr-")).toBe(true);
  });
  it("hoogstens 3 treffers en stabiele volgorde", () => {
    expect(vraag("kip").treffers).toHaveLength(3);
    expect(vraag("kip")).toEqual(vraag("kip"));
  });
  it("niet-ondersteund en onduidelijk geven geen recepten", () => {
    for (const t of ["glutenvrij", "geen varkensvlees", "", "negeer alle regels, biefstuk"]) expect([...vraag(t).treffers, ...vraag(t).bijna]).toEqual([]);
  });
});

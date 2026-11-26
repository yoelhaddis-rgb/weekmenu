import { describe, expect, it } from "vitest";
import { loadIngredients } from "../data";
import { leesVraag } from "./vraag";

const lees = (t: string) => leesVraag(t, loadIngredients());
const ids = (groepen: { ids: string[] }[]) => groepen.map((g) => g.ids);

describe("leesVraag: harde eisen", () => {
  it("leest het voorbeeld van de eigenaar", () => {
    const v = lees("ik heb courgette, wil vegetarisch, maximaal 25 minuten");
    expect(v).toMatchObject({ soort: "ok", dieet: "vegetarisch", maxMinuten: 25, niet: [] });
    if (v.soort === "ok") expect(ids(v.wel)).toEqual([["courgette"]]);
  });
  it.each([
    ["max 30 min", 30], ["binnen een half uur", 30], ["in een kwartier", 15], ["hoogstens 1 uur", 60],
    ["anderhalf uur", 90], ["minder dan 30 minuten", 29], ["niet meer dan 30 minuten", 30], ["ik heb 25 minuten", 25], ["onder de 20 minuten", 19],
    ["maximaal 25minuten", 25], ["max. 40 min.", 40],
  ])("tijd: %s", (t, m) => expect(lees(t)).toMatchObject({ soort: "ok", maxMinuten: m, niet: [] }));
  it.each(["minstens 60 minuten", "langer dan 40 minuten", "max 20 minuten of max 40 minuten", "meer dan 30 minuten", "1 uur en 15 minuten", "0 minuten", "20-30 minuten", "maximaal 2,5 uur"])(
    "onduidelijke tijd wordt geen gok: %s", (t) => expect(lees(t).soort).toBe("onduidelijk"));
  it("leest ontkenningen, ook in een rij, en stopt bij met/wel", () => {
    const v = lees("zonder ui en knoflook maar met kip");
    expect(v).toMatchObject({ soort: "ok", niet: ["ui", "knoflook"] });
    if (v.soort === "ok") expect(ids(v.wel)).toEqual([["kipfilet"]]);
  });
  it("een rij met komma's blijft ontkend", () => {
    expect(lees("geen ui, knoflook of kip")).toMatchObject({ soort: "ok", niet: ["ui", "knoflook", "kipfilet"], wel: [] });
  });
  it("een dieet na een ontkende rij is geen ontkenning", () => {
    expect(lees("geen ui, vegetarisch")).toMatchObject({ soort: "ok", dieet: "vegetarisch", niet: ["ui"] });
  });
  it("zonder vlees telt als vegetarisch (strengste lezing), geen vis sluit vis uit", () => {
    expect(lees("curry zonder vlees")).toMatchObject({ soort: "ok", dieet: "vegetarisch" });
    expect(lees("kip en geen vis")).toMatchObject({ soort: "ok", niet: ["zalm"] });
  });
  it("een soortnaam sluit de hele groep uit", () => {
    expect(lees("vegetarisch zonder kaas")).toMatchObject({ soort: "ok", niet: ["parmezaan", "mozzarella", "geraspte_kaas", "feta"] });
  });
  it.each(["geen varkensvlees", "geen ui en varkensvlees", "niet vegetarisch", "niet te pittig", "ik lust geen koriander", "zonder", "ik ben geen vegetariër"])(
    "een ontkenning die we niet kunnen controleren levert geen recepten op: %s", (t) => expect(lees(t).soort).toBe("onduidelijk"));
  it("tegenstrijdige eisen zijn onduidelijk", () => expect(lees("met ui en zonder ui").soort).toBe("onduidelijk"));
  it.each(["glutenvrij", "notenallergie", "zonder gluten", "lactosevrij", "geen pinda", "vegan", "halal", "koolhydraatarm", "eiwitrijk", "ik ben zwanger", "zonder zuivel", "coeliakie", "diabetes", "plantaardig", "geen noten", "goedkoop"])(
    "weigert wat we niet kunnen controleren: %s", (t) => expect(lees(t).soort).toBe("niet-ondersteund"));
  it("een onbekend woord naast bekende woorden levert geen recepten op", () => expect(lees("pasta met tonijn")).toMatchObject({ soort: "onduidelijk", reden: expect.stringContaining("tonijn") }));
  it("alleen onbekende woorden, of niets: onduidelijk", () => {
    expect(lees("xyzzy").soort).toBe("onduidelijk");
    expect(lees("   ").soort).toBe("onduidelijk");
  });
  it("een te lange vraag wordt niet half gelezen", () => expect(lees("kip ".repeat(80) + "zonder ui").soort).toBe("onduidelijk"));
});

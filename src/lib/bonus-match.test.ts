import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { BonusActie } from "./bonus";
import { parseBonusText } from "./bonus";
import { applyBonuses, matchBonuses, planBonusImport, type MatchProduct } from "./bonus-match";

const WEEK = { vanaf: "2026-11-09", tot: "2026-11-15" };

const product = (id: string, naam: string, size: number, price: number, ingredient = "x"): MatchProduct => ({ id, naam, size, price, ingredient });
const actie = (a: Partial<BonusActie> & Pick<BonusActie, "naam" | "soort">): BonusActie => ({ actietekst: "test", ...a });
const run = (acties: BonusActie[], producten: MatchProduct[]) => matchBonuses(acties, producten);
const statusOf = (r: ReturnType<typeof run>, id: string) => r.find((m) => m.product.id === id);

const GEHAKT = product("1", "AH Gemengd gehakt 500 g", 500, 4.59);

describe("matchBonuses, zeker / twijfel / geen", () => {
  it("exacte naam en inhoud: zeker, bonusprijs = actieprijs", () => {
    const r = run([actie({ naam: "AH Gemengd gehakt", soort: "enkel-prijs", actieprijs: 3.49, normalePrijs: 4.59, inhoud: "500 g" })], [GEHAKT]);
    expect(statusOf(r, "1")).toMatchObject({ status: "zeker", bonusPrice: 3.49 });
  });

  it("andere inhoud bij enkel-prijs: twijfel en geen automatische prijs", () => {
    const r = run([actie({ naam: "AH Gemengd gehakt", soort: "enkel-prijs", actieprijs: 3.49, inhoud: "300 g" })], [GEHAKT]);
    expect(statusOf(r, "1")).toMatchObject({ status: "twijfel" });
    expect(statusOf(r, "1")?.bonusPrice).toBeUndefined();
  });

  it("enkel-prijs zonder inhoud: twijfel (we weten niet voor welke verpakking)", () => {
    const r = run([actie({ naam: "AH Gemengd gehakt", soort: "enkel-prijs", actieprijs: 3.49 })], [GEHAKT]);
    expect(statusOf(r, "1")?.status).toBe("twijfel");
  });

  it("actieprijs hoger dan onze prijs: twijfel", () => {
    const r = run([actie({ naam: "AH Gemengd gehakt", soort: "enkel-prijs", actieprijs: 5.5, inhoud: "500 g" })], [GEHAKT]);
    expect(statusOf(r, "1")?.status).toBe("twijfel");
  });

  it("normale prijs op ah.nl wijkt ver af van onze prijs: twijfel", () => {
    const r = run([actie({ naam: "AH Gemengd gehakt", soort: "enkel-prijs", actieprijs: 3.49, normalePrijs: 9.0, inhoud: "500 g" })], [GEHAKT]);
    expect(statusOf(r, "1")?.status).toBe("twijfel");
  });

  it("Alle <merk> zonder inhoud in de actie: hooguit twijfel, procent op ONZE prijs", () => {
    const p = product("2", "Blue Band Margarine 250 g", 250, 2.49);
    const r = run([actie({ naam: "Alle Blue Band", soort: "enkel-procent", procent: 25 })], [p]);
    expect(statusOf(r, "2")).toMatchObject({ status: "twijfel", bonusPrice: 1.87 });
    const mutti = run([actie({ naam: "Alle Mutti", soort: "enkel-procent", procent: 25 })], [product("20", "Mutti Passata 500 g", 500, 1.5)]);
    expect(statusOf(mutti, "20")?.status).toBe("twijfel");
    const jong = run([actie({ naam: "Alle AH jong", soort: "enkel-procent", procent: 25 })], [product("21", "AH Jong belegen kaas 400 g", 400, 4)]);
    expect(statusOf(jong, "21")?.status).toBe("twijfel");
  });

  it("procent rondt af op centen vanaf onze prijs", () => {
    const p = product("3", "AH Varkenshaas", 1, 5.4);
    const r = run([actie({ naam: "AH Varkenshaas", soort: "enkel-procent", procent: 10, normalePrijs: 6, inhoud: "per stuk" })], [p]);
    expect(statusOf(r, "3")).toMatchObject({ status: "zeker", bonusPrice: 4.86 });
  });

  it("kale \"Alle AH\" raakt geen enkel product", () => {
    expect(run([actie({ naam: "Alle AH", soort: "enkel-procent", procent: 25 })], [GEHAKT])).toEqual([]);
  });

  it("een prefix zonder \"Alle\" is nooit zeker, ook niet met inhoud", () => {
    const r = run([actie({ naam: "AH Gemengd", soort: "enkel-prijs", actieprijs: 3.49, inhoud: "500 g" })], [GEHAKT]);
    expect(statusOf(r, "1")?.status).toBe("twijfel");
  });

  it("een voorwaarde (vanaf 2 stuks, Premium, op=op) maakt een exacte naam hooguit twijfel", () => {
    const r = run([actie({ naam: "AH Gemengd gehakt", soort: "enkel-prijs", actieprijs: 3.49, inhoud: "500 g", voorwaarde: true })], [GEHAKT]);
    expect(statusOf(r, "1")?.status).toBe("twijfel");
  });

  it("Alle <merk> met een merk dat niet het begin van onze naam is: geen", () => {
    const r = run([actie({ naam: "Alle Mutti", soort: "enkel-procent", procent: 25 })], [GEHAKT]);
    expect(statusOf(r, "1")).toBeUndefined();
  });

  it("Alle AH <ander assortiment> raakt niet elk AH-product", () => {
    const r = run([actie({ naam: "Alle AH Zaanlander", soort: "enkel-procent", procent: 25 })], [GEHAKT]);
    expect(statusOf(r, "1")).toBeUndefined();
  });

  it("samengestelde naam (of, komma, voetnoot) is nooit zeker", () => {
    const p = product("4", "Coca-Cola Original 1,5 l", 1500, 2.19);
    const r = run([actie({ naam: "Alle Coca-Cola of Fanta 8-packs 250 ml", soort: "enkel-prijs", actieprijs: 4.49 })], [p]);
    expect(statusOf(r, "4")?.status).not.toBe("zeker");
    const r2 = run([actie({ naam: "Alle Blue Band", soort: "enkel-procent", procent: 25, voetnoot: true })], [product("2", "Blue Band Margarine 250 g", 250, 2.49)]);
    expect(statusOf(r2, "2")?.status).toBe("twijfel");
  });

  it("naam die maar deels past (AH Biologisch Komkommer vs AH Komkommer): twijfel", () => {
    const p = product("5", "AH Komkommer (per stuk)", 1, 0.85);
    const r = run([actie({ naam: "AH Biologisch Komkommer", soort: "enkel-procent", procent: 20 })], [p]);
    expect(statusOf(r, "5")?.status).toBe("twijfel");
  });

  it("zelfde naam in twee verpakkingen zonder inhoud: twijfel; met inhoud alleen de juiste", () => {
    const a = product("6", "AH Olijfolie mild", 250, 2.99);
    const b = product("7", "AH Olijfolie mild", 500, 4.79);
    const zonder = run([actie({ naam: "AH Olijfolie mild", soort: "enkel-procent", procent: 20 })], [a, b]);
    expect(statusOf(zonder, "6")?.status).toBe("twijfel");
    expect(statusOf(zonder, "7")?.status).toBe("twijfel");
    const met = run([actie({ naam: "AH Olijfolie mild", soort: "enkel-prijs", actieprijs: 3.99, inhoud: "500 ml" })], [a, b]);
    expect(statusOf(met, "7")).toMatchObject({ status: "zeker", bonusPrice: 3.99 });
    expect(statusOf(met, "6")).toBeUndefined();
  });

  it("ca.-inhoud (variabel gewicht) is bij enkel-prijs nooit zeker", () => {
    const p = product("8", "AH Varkenshaas", 480, 6.0);
    const r = run([actie({ naam: "AH Varkenshaas", soort: "enkel-prijs", actieprijs: 5.4, inhoud: "ca. 480 g" })], [p]);
    expect(statusOf(r, "8")?.status).toBe("twijfel");
  });

  it("Alle <merk> met inhoudsbereik in de naam: nooit zeker, wel een voorgestelde prijs als onze size erin valt", () => {
    const binnen = product("9", "Philadelphia Naturel 175 g", 175, 2.5);
    const buiten = product("10", "Philadelphia Naturel 300 g", 300, 3.5);
    const r = run([actie({ naam: "Alle Philadelphia 175-200 gram", soort: "enkel-prijs", actieprijs: 1.99 })], [binnen, buiten]);
    expect(statusOf(r, "9")).toMatchObject({ status: "twijfel", bonusPrice: 1.99 });
    expect(statusOf(r, "10")?.status).toBe("twijfel");
    expect(statusOf(r, "10")?.bonusPrice).toBeUndefined();
  });

  it("inhoud wordt ook uit onze productnaam gehaald (blik: size 1, naam 400 g)", () => {
    const p = product("11", "AH Terra Kikkererwten 400 g", 1, 0.89);
    const r = run([actie({ naam: "AH Terra Kikkererwten", soort: "enkel-prijs", actieprijs: 0.69, inhoud: "400 g" })], [p]);
    expect(statusOf(r, "11")).toMatchObject({ status: "zeker", bonusPrice: 0.69 });
  });
});

describe("matchBonuses, korting in euro", () => {
  const p = product("12", "AH Uit eigen keuken stamppotten 500 g", 500, 3.5);
  it("price - korting", () => {
    const r = run([actie({ naam: "AH Uit eigen keuken stamppotten 500 gram", soort: "enkel-korting", kortingEuro: 1 })], [p]);
    expect(statusOf(r, "12")).toMatchObject({ status: "zeker", bonusPrice: 2.5 });
  });
  it("nooit een prijs van 0 of lager: dan geen bonus", () => {
    const r = run([actie({ naam: "AH Uit eigen keuken stamppotten 500 gram", soort: "enkel-korting", kortingEuro: 3.5 })], [p]);
    expect(statusOf(r, "12")?.status).toBe("twijfel");
    expect(statusOf(r, "12")?.bonusPrice).toBeUndefined();
    const r2 = run([actie({ naam: "AH Uit eigen keuken stamppotten 500 gram", soort: "enkel-korting", kortingEuro: 4 })], [p]);
    expect(statusOf(r2, "12")?.bonusPrice).toBeUndefined();
  });
});

describe("matchBonuses, meerstuks en andere soorten krijgen nooit een bonus", () => {
  const avocado = product("13", "AH Avocado (per stuk)", 1, 1.45);
  it.each(["meerstuks", "onbekend"] as const)("%s: genegeerd, geen bonusPrice", (soort) => {
    const r = run([actie({ naam: "AH Avocado", soort, actietekst: "2 voor 1.99", actieprijs: 1.99 })], [avocado]);
    expect(statusOf(r, "13")).toMatchObject({ status: "genegeerd" });
    expect(statusOf(r, "13")?.bonusPrice).toBeUndefined();
  });

  it("bezorging wordt niet eens gematcht", () => {
    const r = run([actie({ naam: "AH Avocado", soort: "bezorging" })], [avocado]);
    expect(r).toEqual([]);
  });

  it("een zekere enkelstuks-actie wint van een meerstuks-actie op hetzelfde product", () => {
    const r = run(
      [
        actie({ naam: "AH Avocado", soort: "meerstuks", actieprijs: 1.99 }),
        actie({ naam: "AH Avocado", soort: "enkel-procent", procent: 10, inhoud: "per stuk" }),
      ],
      [avocado],
    );
    expect(statusOf(r, "13")).toMatchObject({ status: "zeker", bonusPrice: 1.31 });
  });

  it("twee zekere acties met verschillende prijzen: twijfel", () => {
    const r = run(
      [actie({ naam: "AH Avocado", soort: "enkel-procent", procent: 10, inhoud: "per stuk" }), actie({ naam: "AH Avocado", soort: "enkel-procent", procent: 20, inhoud: "per stuk" })],
      [avocado],
    );
    expect(statusOf(r, "13")?.status).toBe("twijfel");
  });
});

describe("applyBonuses", () => {
  const FILE = [
    "{",
    '  "producten": {',
    '    "gehakt": [',
    '      { "id": "1", "naam": "AH Gemengd gehakt 500 g", "size": 500, "price": 4.59, "gezien": "2026-11-15" },',
    '      { "id": "2", "naam": "AH Rundergehakt", "size": 300, "price": 4.15, "bonusPrice": 3.5, "bonusGeldigVanaf": "2026-11-02", "bonusGeldigTot": "2026-11-08", "gezien": "2026-11-08" },',
    '      { "id": "3", "naam": "AH Ander", "size": 300, "price": 1.15, "bonusPrice": 1, "bonusGeldigVanaf": "2026-11-09", "bonusGeldigTot": "2026-11-15" }',
    "    ]",
    "  }",
    "}",
    "",
  ].join("\n");

  it("schrijft bonusvelden direct na price en laat de rest van de regel staan", () => {
    const { text } = applyBonuses(FILE, [{ id: "1", bonusPrice: 3.49 }], WEEK, "2026-11-09");
    expect(text).toContain('"price": 4.59, "bonusPrice": 3.49, "bonusGeldigVanaf": "2026-11-09", "bonusGeldigTot": "2026-11-15", "gezien": "2026-11-15" },');
    expect(JSON.parse(text).producten.gehakt[0].bonusPrice).toBe(3.49);
  });

  it("verwijdert verlopen bonusvelden van andere producten, maar laat een bonus van deze week staan", () => {
    const { text, verwijderd } = applyBonuses(FILE, [{ id: "1", bonusPrice: 3.49 }], WEEK, "2026-11-09");
    expect(verwijderd).toEqual(["2"]);
    const rows = JSON.parse(text).producten.gehakt;
    expect(rows[1].bonusPrice).toBeUndefined();
    expect(rows[1].bonusGeldigTot).toBeUndefined();
    expect(rows[1].gezien).toBe("2026-11-08");
    expect(rows[2].bonusPrice).toBe(1);
  });

  it("vervangt een bestaande bonus van hetzelfde product, zonder dubbele velden", () => {
    const { text } = applyBonuses(FILE, [{ id: "3", bonusPrice: 0.99 }], WEEK, "2026-11-09");
    expect(text.match(/"bonusPrice"/g)).toHaveLength(1);
    expect(JSON.parse(text).producten.gehakt[2].bonusPrice).toBe(0.99);
  });

  it("een bonus die op de eerste dag van de nieuwe week afloopt wordt niet verwijderd (grens)", () => {
    const grens = FILE.replace('"bonusGeldigTot": "2026-11-08"', '"bonusGeldigTot": "2026-11-09"');
    const { text, verwijderd } = applyBonuses(grens, [], WEEK, "2026-11-09");
    expect(verwijderd).toEqual([]);
    expect(text).toBe(grens);
  });

  it("zonder updates blijft alleen het opruimen over, de diff is klein", () => {
    const { text } = applyBonuses(FILE, [], WEEK, "2026-11-09");
    expect(text.split("\n").filter((l, i) => l !== FILE.split("\n")[i])).toHaveLength(1);
  });

  it("weigert een prijs <= 0 en een onbekend product", () => {
    expect(() => applyBonuses(FILE, [{ id: "1", bonusPrice: 0 }], WEEK, "2026-11-09")).toThrow();
    expect(() => applyBonuses(FILE, [{ id: "999", bonusPrice: 1 }], WEEK, "2026-11-09")).toThrow();
  });

  it("weigert een bonus die niet onder onze prijs ligt", () => {
    expect(() => applyBonuses(FILE, [{ id: "1", bonusPrice: 4.59 }], WEEK, "2026-11-09")).toThrow();
  });
});

describe("matchBonuses, Codex-review", () => {
  const AVOCADO = product("169797", "AH Avocado (per stuk)", 1, 1.45);

  it("een uitgesloten actie (vanaf N, Bonus Box, Premium) is genegeerd, zonder prijs", () => {
    const r = run([actie({ naam: "AH Avocado", soort: "enkel-procent", procent: 25, inhoud: "per stuk", voorwaarde: true, uitgesloten: "vanaf 2 stuks" })], [AVOCADO]);
    expect(statusOf(r, "169797")).toMatchObject({ status: "genegeerd" });
    expect(statusOf(r, "169797")?.bonusPrice).toBeUndefined();
  });

  it("Alle AH Biologisch (groente) is nooit zeker voor spaghetti", () => {
    const spaghetti = product("159760", "AH Biologisch Spaghetti", 500, 0.69, "spaghetti");
    const r = run([actie({ naam: "Alle AH Biologisch (groente)", soort: "enkel-procent", procent: 25, inhoud: "500 g" })], [spaghetti]);
    expect(statusOf(r, "159760")).toBeUndefined();
  });

  it("Alle <merk> (kwalificatie) die past bij het product: hooguit twijfel, nooit zeker", () => {
    const sla = product("5", "AH Biologisch Sla", 500, 1.2, "groente");
    const r = run([actie({ naam: "Alle AH Biologisch (groente)", soort: "enkel-procent", procent: 25, inhoud: "500 g" })], [sla]);
    expect(statusOf(r, "5")?.status).toBe("twijfel");
  });

  it("ca. 250 g tegen onze 400 g verpakking is nooit zeker", () => {
    const wok = product("7", "AH Wokgroente Chinees 400 g", 400, 2.49);
    const r = run([actie({ naam: "AH Wokgroente Chinees", soort: "enkel-procent", procent: 25, inhoud: "ca. 250 g" })], [wok]);
    expect(statusOf(r, "7")?.status).toBe("twijfel");
  });

  it("ca. 400 g tegen onze 400 g verpakking is bij een procentactie twijfel, met een voorgestelde prijs (derde her-review)", () => {
    const wok = product("7", "AH Wokgroente Chinees 400 g", 400, 2.49);
    const r = run([actie({ naam: "AH Wokgroente Chinees", soort: "enkel-procent", procent: 25, inhoud: "ca. 400 g" })], [wok]);
    expect(statusOf(r, "7")).toMatchObject({ status: "twijfel", bonusPrice: 1.87 });
  });
});

describe("applyBonuses, vrijdagse overgang", () => {
  const FILE = [
    "{",
    '  "producten": {',
    '    "x": [',
    '      { "id": "1", "naam": "AH Lopend", "size": 1, "price": 2, "bonusPrice": 1.5, "bonusGeldigVanaf": "2026-11-16", "bonusGeldigTot": "2026-11-22" },',
    '      { "id": "2", "naam": "AH Oud", "size": 1, "price": 2, "bonusPrice": 1.5, "bonusGeldigVanaf": "2026-11-09", "bonusGeldigTot": "2026-11-15" },',
    '      { "id": "3", "naam": "AH Nieuw", "size": 1, "price": 2 }',
    "    ]",
    "  }",
    "}",
    "",
  ].join("\n");
  const VOLGENDE = { vanaf: "2026-11-23", tot: "2026-11-29" };

  it("op vrijdag 20 nov blijft een bonus die t/m zondag 22 nov loopt staan en gaat de nieuwe in wacht", () => {
    const { text, verwijderd, pending } = applyBonuses(FILE, [{ id: "1", bonusPrice: 1.2 }, { id: "3", bonusPrice: 1.4 }], VOLGENDE, "2026-11-20");
    const rows = JSON.parse(text).producten.x;
    expect(rows[0].bonusPrice).toBe(1.5);
    expect(rows[0].bonusGeldigTot).toBe("2026-11-22");
    expect(pending).toEqual([{ id: "1", tot: "2026-11-22" }]);
    expect(verwijderd).toEqual(["2"]);
    expect(rows[1].bonusPrice).toBeUndefined();
    expect(rows[2]).toMatchObject({ bonusPrice: 1.4, bonusGeldigVanaf: "2026-11-23" });
  });

  it("zonder updates verwijdert alleen wat al voorbij is (einddatum voor vandaag)", () => {
    const { verwijderd } = applyBonuses(FILE, [], VOLGENDE, "2026-11-20");
    expect(verwijderd).toEqual(["2"]);
  });
});

/** Eén kaart zoals in de echte tekst van ah.nl/bonus: naam / actieregel(s) / naam nog eens / staart (prijzen, inhoud, "0", "0"). */
const kaart = (naam: string, kop: string | string[], ...staart: string[]) => [naam, ...(Array.isArray(kop) ? kop : [kop]), naam, ...staart];

describe("planBonusImport, van geplakte tekst tot --apply", () => {
  const TEXT = (week: string, ...body: string[][]) => ["Etos acties", week, ...body.flat()].join("\n");
  const FILE = [
    "{",
    '  "producten": {',
    '    "avocado": [',
    '      { "id": "169797", "naam": "AH Avocado (per stuk)", "size": 1, "price": 1.45, "gezien": "2026-11-15" }',
    "    ],",
    '    "vlees": [',
    '      { "id": "1", "naam": "AH Gemengd gehakt 500 g", "size": 500, "price": 4.59, "bonusPrice": 3.5, "bonusGeldigVanaf": "2026-11-16", "bonusGeldigTot": "2026-11-22" }',
    "    ]",
    "  }",
    "}",
    "",
  ].join("\n");
  const kies = (tekst: string, today: string, accept: string[] = []) => {
    const { week, weekFout, acties } = parseBonusText(tekst, today);
    return planBonusImport(FILE, week, acties, today, new Set(accept), weekFout);
  };

  it("gesplitste staffel schrijft niets, ook niet met --accept", () => {
    const tekst = TEXT("16 t/m 22 nov", kaart("AH Avocado", ["2 stuks 35%", "25% korting"], "per stuk"));
    expect(kies(tekst, "2026-11-16").text).toBe(FILE);
    expect(() => kies(tekst, "2026-11-16", ["169797"])).toThrow(/169797/);
  });

  it("vanaf 2 stuks na het product wordt niet toegepast, ook niet met --accept", () => {
    for (const regel of ["vanaf 2 stuks", "Bonus Box"]) {
      const tekst = TEXT("16 t/m 22 nov", kaart("AH Avocado", "25% korting", "per stuk", regel));
      expect(() => kies(tekst, "2026-11-16", ["169797"])).toThrow(/169797/);
      expect(kies(tekst, "2026-11-16").text).toBe(FILE);
    }
  });

  it("een gewone enkelstuks-actie wordt wel geschreven met begin- en einddatum", () => {
    const r = kies(TEXT("23 t/m 29 nov", kaart("AH Avocado", "25% korting", "per stuk")), "2026-11-23", ["169797"]);
    expect(JSON.parse(r.text).producten.avocado[0]).toMatchObject({ bonusPrice: 1.09, bonusGeldigVanaf: "2026-11-23", bonusGeldigTot: "2026-11-29" });
  });

  it("vrijdag 20 nov: de nog lopende bonus blijft en de nieuwe week komt in pending", () => {
    const r = kies(TEXT("23 t/m 29 nov", kaart("AH Gemengd gehakt", "voor 3.29", "3.29", "4.59", "500 g")), "2026-11-20", ["1"]);
    expect(JSON.parse(r.text).producten.vlees[0]).toMatchObject({ bonusPrice: 3.5, bonusGeldigTot: "2026-11-22" });
    expect(r.pending).toEqual([{ id: "1", tot: "2026-11-22" }]);
    expect(r.verwijderd).toEqual([]);
  });
});

describe("planBonusImport, standaard weigeren (tweede her-review)", () => {
  const TEXT = (week: string, ...body: (string | string[])[]) => ["Etos acties", week, ...body.flat()].join("\n");
  const FILE = [
    "{",
    '  "producten": {',
    '    "avocado": [',
    '      { "id": "169797", "naam": "AH Avocado (per stuk)", "size": 1, "price": 1.45, "gezien": "2026-11-15" }',
    "    ],",
    '    "wok": [',
    '      { "id": "7", "naam": "AH Wokgroente Chinees 400 g", "size": 400, "price": 2.49 }',
    "    ],",
    '    "vlees": [',
    '      { "id": "1", "naam": "AH Gemengd gehakt 500 g", "size": 500, "price": 4.59, "bonusPrice": 3.5, "bonusGeldigVanaf": "2026-11-17", "bonusGeldigTot": "2026-11-23" }',
    "    ]",
    "  }",
    "}",
    "",
  ].join("\n");
  const kies = (tekst: string, today: string, accept: string[] = []) => {
    const { week, weekFout, acties } = parseBonusText(tekst, today);
    return planBonusImport(FILE, week, acties, today, new Set(accept), weekFout);
  };
  /** Niets geschreven, en ook --accept weigert dit product. */
  const nooit = (tekst: string, today: string, id = "169797") => {
    expect(kies(tekst, today).text).toBe(FILE);
    expect(kies(tekst, today).matches.find((m) => m.product.id === id)?.status).not.toBe("zeker");
    expect(() => kies(tekst, today, [id])).toThrow(new RegExp(id));
  };

  it("controle: de schone vorm onder een juiste maandag-t/m-zondag-kop is zeker en wordt geschreven", () => {
    const r = kies(TEXT("23 t/m 29 nov", kaart("AH Avocado", "25% korting", "per stuk")), "2026-11-23", ["169797"]);
    expect(r.matches.find((m) => m.product.id === "169797")).toMatchObject({ status: "zeker", bonusPrice: 1.09 });
    expect(JSON.parse(r.text).producten.avocado[0]).toMatchObject({ bonusPrice: 1.09, bonusGeldigVanaf: "2026-11-23", bonusGeldigTot: "2026-11-29" });
  });

  it.each([
    [kaart("AH Avocado", ["2 stuks 35%", "hele week", "25% korting"])],
    [kaart("AH Avocado", ["25% korting", "2 stuks 35%"])],
    [kaart("AH Avocado", "25% korting", "hele week", "per stuk")],
    [kaart("AH Avocado", ["25% korting", "10% korting"], "per stuk")],
  ])("bevinding 1: staffel of looptijd in de kaart schrijft nooit (%j)", (body) => {
    nooit(TEXT("23 t/m 29 nov", body), "2026-11-23");
  });

  it.each([
    [kaart("AH Avocado", "25% korting", "per stuk", "bij aankoop van 2")],
    [kaart("AH Avocado", ["Bonus Box", "25% korting"], "per stuk")],
    [kaart("AH Avocado (bij aankoop van 2)", "25% korting", "per stuk")],
    [kaart("AH Avocado", "25% korting", "per stuk", "*M.u.v. biologisch")],
    [kaart("AH Avocado", "25% korting", "per stuk", "alleen in de app")],
  ])("bevinding 2: voorwaarde ergens in de kaart schrijft nooit, ook niet met --accept (%j)", (body) => {
    nooit(TEXT("23 t/m 29 nov", body), "2026-11-23");
  });

  it("bevinding 2: Kies alternatief in de kaart sluit uit, ook niet met --accept", () => {
    nooit(TEXT("23 t/m 29 nov", kaart("AH Avocado", "25% korting", "per stuk", "Kies alternatief")), "2026-11-23");
  });

  it.each([["Vandaag"], ["Morgen"], ["t/m woensdag"]])("bevinding 3: looptijd %s onder een toekomstige week schrijft nooit", (timing) => {
    nooit(TEXT("23 t/m 29 nov", kaart("AH Avocado", ["25% korting", timing], "per stuk")), "2026-11-20");
  });

  it("bevinding 3: een actie onder de tweede weekkop wordt niet onder de eerste geschreven", () => {
    nooit(TEXT("16 t/m 22 nov", "Vlees", "23 t/m 29 nov", kaart("AH Avocado", "25% korting", "per stuk")), "2026-11-16");
  });

  it("eigenaarsbesluit: een tweede weekkop na de kaart (na de teller) maakt ook de eerste week onschrijfbaar", () => {
    nooit(TEXT("16 t/m 22 nov", kaart("AH Avocado", "25% korting", "per stuk", "0", "0"), "23 t/m 29 nov", "Vlees"), "2026-11-16");
  });

  it("bevinding 4: ca.-gewicht in de naam bij een vaste prijs (voor X) is nooit zeker en niet te accepteren", () => {
    nooit(TEXT("23 t/m 29 nov", kaart("AH Wokgroente Chinees ca. 400 g", "voor 1.79")), "2026-11-23", "7");
  });

  it("bevinding 5: vrijdag 20 nov, een bonus die t/m maandag 23 nov loopt blijft staan en gaat in pending", () => {
    const r = kies(TEXT("23 t/m 29 nov", kaart("AH Gemengd gehakt", "voor 3.29", "3.29", "4.59", "500 g")), "2026-11-20", ["1"]);
    expect(JSON.parse(r.text).producten.vlees[0]).toMatchObject({ bonusPrice: 3.5, bonusGeldigVanaf: "2026-11-17", bonusGeldigTot: "2026-11-23" });
    expect(r.pending).toEqual([{ id: "1", tot: "2026-11-23" }]);
    expect(r.geschreven.map((m) => m.product.id)).not.toContain("1");
  });
});

describe("applyBonuses, lopende bonus tot en met de nieuwe begindatum", () => {
  const FILE = '{ "producten": { "x": [\n  { "id": "1", "naam": "AH Lopend", "size": 1, "price": 2, "bonusPrice": 1.5, "bonusGeldigVanaf": "2026-11-17", "bonusGeldigTot": "2026-11-23" }\n] } }\n';
  it("einddatum gelijk aan de nieuwe begindatum en een andere periode: pending, niet overschreven", () => {
    const { text, pending } = applyBonuses(FILE, [{ id: "1", bonusPrice: 1.2 }], { vanaf: "2026-11-23", tot: "2026-11-29" }, "2026-11-20");
    expect(text).toBe(FILE);
    expect(pending).toEqual([{ id: "1", tot: "2026-11-23" }]);
  });
});

describe("matchBonuses, derde her-review: haakjes en hoeveelheden", () => {
  const AVOCADO = product("169797", "AH Avocado (per stuk)", 1, 1.45);
  const RUND = [product("4004", "AH Rundergehakt 300 g", 300, 4.15), product("4011", "AH Rundergehakt 500 g", 500, 5.4), product("3954", "AH Rundergehakt 1 kg", 1000, 10.69)];

  it("bevinding 3: tekst tussen haakjes die niet in onze naam staat (eetrijp) is hooguit twijfel", () => {
    const r = run([actie({ naam: "AH Avocado (eetrijp)", soort: "enkel-procent", procent: 25, inhoud: "per stuk" })], [AVOCADO]);
    expect(statusOf(r, "169797")?.status).toBe("twijfel");
  });

  it("bevinding 3: dezelfde kwalificatie tussen haakjes als in onze naam mag zeker zijn", () => {
    const r = run([actie({ naam: "AH Avocado (per stuk)", soort: "enkel-procent", procent: 25, inhoud: "per stuk" })], [AVOCADO]);
    expect(statusOf(r, "169797")).toMatchObject({ status: "zeker", bonusPrice: 1.09 });
  });

  it.each(["AH Rundergehakt (2 x 500 g)", "AH Rundergehakt 2x500g", "AH Rundergehakt 2 x 500 gram"])("bevinding 4: %s is nooit zeker; alleen het totaal (1 kg) krijgt een voorstel", (naam) => {
    const r = run([actie({ naam, soort: "enkel-prijs", actieprijs: 4.99 })], RUND);
    expect(r.filter((m) => m.status === "zeker")).toEqual([]);
    expect(statusOf(r, "4011")?.bonusPrice).toBeUndefined();
    expect(statusOf(r, "4004")?.bonusPrice).toBeUndefined();
  });

  it("bevinding 4: een inhoudsregel 2 x 500 g vergelijkt het totaal en is nooit zeker", () => {
    const r = run([actie({ naam: "AH Rundergehakt", soort: "enkel-procent", procent: 20, inhoud: "2 x 500 g" })], RUND);
    expect(r.filter((m) => m.status === "zeker")).toEqual([]);
    expect(statusOf(r, "4011")?.bonusPrice).toBeUndefined();
  });

  it("bevinding 4: ca. en een bereik in de naam (ca. 400 g (350-450 g)) zijn nooit zeker", () => {
    const wok = product("7", "AH Wokgroente Chinees 400 g", 400, 2.49);
    for (const soort of ["enkel-prijs", "enkel-procent"] as const) {
      const r = run([actie({ naam: "AH Wokgroente Chinees ca. 400 g (350-450 g)", soort, actieprijs: 1.79, procent: 25 })], [wok]);
      expect(statusOf(r, "7")?.status).toBe("twijfel");
    }
  });

  it("bevinding 4: ca. in de inhoudsregel is ook bij een procentactie nooit zeker", () => {
    const wok = product("7", "AH Wokgroente Chinees 400 g", 400, 2.49);
    const r = run([actie({ naam: "AH Wokgroente Chinees", soort: "enkel-procent", procent: 25, inhoud: "ca. 400 g" })], [wok]);
    expect(statusOf(r, "7")?.status).toBe("twijfel");
  });
});


describe("planBonusImport, derde her-review", () => {
  const TEXT = (...body: (string | string[])[]) => ["Etos acties", ...body.flat()].join("\n");
  const FILE = [
    "{",
    '  "producten": {',
    '    "avocado": [',
    '      { "id": "169797", "naam": "AH Avocado (per stuk)", "size": 1, "price": 1.45, "gezien": "2026-11-15" }',
    "    ],",
    '    "wok": [',
    '      { "id": "7", "naam": "AH Wokgroente Chinees 400 g", "size": 400, "price": 2.49 }',
    "    ]",
    "  }",
    "}",
    "",
  ].join("\n");
  const kies = (tekst: string, today: string, accept: string[] = []) => {
    const { week, weekFout, acties } = parseBonusText(tekst, today);
    return planBonusImport(FILE, week, acties, today, new Set(accept), weekFout);
  };
  const nooit = (tekst: string, today: string, id = "169797") => {
    expect(kies(tekst, today).text).toBe(FILE);
    expect(kies(tekst, today).matches.find((m) => m.product.id === id)?.status).not.toBe("zeker");
    expect(() => kies(tekst, today, [id])).toThrow(new RegExp(id));
  };
  const nietAutomatisch = (tekst: string, today: string, id = "169797") => {
    expect(kies(tekst, today).text).toBe(FILE);
    expect(kies(tekst, today).matches.find((m) => m.product.id === id)?.status).not.toBe("zeker");
  };

  it("controle: schone vorm onder 23 t/m 29 nov is zeker en schrijft 1.09", () => {
    const r = kies(TEXT("23 t/m 29 nov", kaart("AH Avocado", "25% korting", "per stuk")), "2026-11-23", ["169797"]);
    expect(r.matches.find((m) => m.product.id === "169797")).toMatchObject({ status: "zeker", bonusPrice: 1.09 });
    expect(JSON.parse(r.text).producten.avocado[0]).toMatchObject({ bonusPrice: 1.09, bonusGeldigVanaf: "2026-11-23", bonusGeldigTot: "2026-11-29" });
  });

  it("bevinding 1: Bonus Box tussen staffel en actie schrijft nooit, ook niet met --accept", () => {
    nooit(TEXT("23 t/m 29 nov", kaart("AH Avocado", ["2 stuks 35%", "Bonus Box", "25% korting"], "per stuk")), "2026-11-23");
  });

  it.each(["bij afname van 2 stuks", "Vandaag", "Morgen", "t/m woensdag"])("bevinding 1/2: %s na de schone kaart schrijft nooit, ook niet met --accept", (regel) => {
    nooit(TEXT("23 t/m 29 nov", kaart("AH Avocado", "25% korting", "per stuk", regel)), "2026-11-23");
  });

  it("bevinding 2 (eigenaarsbesluit): twee weekkoppen (de tweede met harde spaties): geen week, niets geschreven", () => {
    for (const sp of [" ", " "]) {
      nooit(TEXT("16 t/m 22 nov", `23${sp}t/m${sp}29 nov`, "Fruit, verse sappen", kaart("AH Avocado", "25% korting", "per stuk")), "2026-11-16");
    }
  });

  it("bevinding 3: AH Avocado (eetrijp) wordt niet automatisch op de gewone avocado geschreven", () => {
    nietAutomatisch(TEXT("23 t/m 29 nov", kaart("AH Avocado (eetrijp)", "25% korting", "per stuk")), "2026-11-23");
  });

  it("bevinding 4: ca. 400 g (350-450 g) met voor 1.79 schrijft nooit", () => {
    nooit(TEXT("23 t/m 29 nov", kaart("AH Wokgroente Chinees ca. 400 g (350-450 g)", "voor 1.79")), "2026-11-23", "7");
  });

  it("vals alarm: twee schone kaarten na elkaar worden allebei zeker geschreven", () => {
    const r = kies(
      TEXT("23 t/m 29 nov", kaart("AH Avocado", "25% korting", "per stuk", "0", "0"), kaart("AH Wokgroente Chinees", "25% korting", "400 g", "0", "0")),
      "2026-11-23",
      ["169797", "7"],
    );
    expect(r.matches.map((m) => [m.product.id, m.status])).toEqual([["169797", "zeker"], ["7", "zeker"]]);
    expect(r.geschreven).toHaveLength(2);
  });
});

describe("planBonusImport, voorwaarde na de teller", () => {
  const FILE = '{ "producten": { "avocado": [\n  { "id": "169797", "naam": "AH Avocado (per stuk)", "size": 1, "price": 1.45 }\n], "wok": [\n  { "id": "7", "naam": "AH Wokgroente Chinees 400 g", "size": 400, "price": 2.49 }\n] } }\n';
  const kies = (accept: string[] = []) => {
    const tekst = [
      "Etos acties",
      "23 t/m 29 nov",
      ...kaart("AH Avocado", "25% korting", "per stuk", "0", "0"),
      "bij afname van 2 stuks",
      ...kaart("AH Wokgroente Chinees", "25% korting", "400 g", "0", "0"),
    ].join("\n");
    const { week, acties } = parseBonusText(tekst, "2026-11-23");
    return planBonusImport(FILE, week, acties, "2026-11-23", new Set(accept));
  };

  it("geen van beide kaarten is zeker of met --accept te schrijven", () => {
    expect(kies().text).toBe(FILE);
    expect(kies().matches.filter((m) => m.status === "zeker")).toEqual([]);
    expect(() => kies(["169797"])).toThrow(/169797/);
    expect(() => kies(["7"])).toThrow(/7/);
  });
});

const ECHT = readFileSync(join(process.cwd(), "data", "producten.json"), "utf8");

describe("planBonusImport, vierde her-review: witte lijst per kaart (echte catalogus)", () => {
  const TODAY = "2026-11-23";
  const kies = (body: string[], accept: string[] = []) => {
    const { week, weekFout, acties } = parseBonusText(["Etos acties", "23 t/m 29 nov", ...body].join("\n"), TODAY);
    return planBonusImport(ECHT, week, acties, TODAY, new Set(accept), weekFout);
  };
  const statusVan = (body: string[], id: string) => kies(body).matches.find((m) => m.product.id === id)?.status;
  /** Uitgesloten: niets geschreven, genegeerd (geen twijfel) en --accept weigert. */
  const uitgesloten = (body: string[], id = "169797") => {
    expect(kies(body).text).toBe(ECHT);
    expect(statusVan(body, id)).toBe("genegeerd");
    expect(() => kies(body, [id])).toThrow(new RegExp(id));
  };
  const AVOCADO = kaart("AH Avocado", "25% korting", "per stuk", "0", "0");

  it("controle: een schone avocadokaart is zeker en schrijft 1.09", () => {
    const r = kies(AVOCADO, ["169797"]);
    expect(r.matches.find((m) => m.product.id === "169797")).toMatchObject({ status: "zeker", bonusPrice: 1.09 });
    expect(r.text).toContain('"id": "169797", "naam": "AH Avocado (per stuk)", "size": 1, "price": 1.45, "bonusPrice": 1.09, "bonusGeldigVanaf": "2026-11-23", "bonusGeldigTot": "2026-11-29"');
  });

  it("controle: twee schone kaarten na elkaar zijn allebei zeker", () => {
    const r = kies([...AVOCADO, ...kaart("AH Rundergehakt", "25% korting", "500 g", "0", "0")], ["169797", "4011"]);
    expect(r.geschreven.map((m) => [m.product.id, m.status, m.bonusPrice])).toEqual([["169797", "zeker", 1.09], ["4011", "zeker", 4.05]]);
  });

  it("bevinding 1: op=op na de teller sluit de kaart uit, ook met --accept", () => {
    uitgesloten([...AVOCADO, "op=op"]);
  });

  it("bevinding 1: 2 stuks 35% / Exclusief voor Bonus Box in de kaart ervoor sluit de kaart uit, ook met --accept", () => {
    uitgesloten([...kaart("AH Mango", "2 stuks 35%", "Exclusief voor Bonus Box"), ...AVOCADO]);
  });

  it("bevinding 1: elke onbekende regel in of rond de kaart sluit uit (geen twijfel)", () => {
    uitgesloten(kaart("AH Avocado", "25% korting", "per stuk", "Kies alternatief", "0", "0"));
    uitgesloten(["Probeer nu", ...AVOCADO]);
  });

  it("eigenaarsbesluit: een advertentieblok vóór de kaart is neutraal", () => {
    expect(statusVan(["Lekker bij de kerst", "Advertentie", ...AVOCADO], "169797")).toBe("zeker");
  });

  it("bevinding 2: een korte datumreeks in de kaart vóór de teller sluit de kaart uit en maakt de week ongeldig", () => {
    uitgesloten(kaart("AH Avocado", "25% korting", "per stuk", "23 t/m 25 nov", "0", "0"));
  });

  it("bevinding 3: --accept 4004 op AH Rundergehakt 2x500g weigert met een reden over de verpakking", () => {
    const body = kaart("AH Rundergehakt", "25% korting", "2x500g", "0", "0");
    expect(kies(body).text).toBe(ECHT);
    expect(() => kies(body, ["4004"])).toThrow(/4004.*(verpakking|inhoud)/);
    expect(() => kies(body, ["3954"])).toThrow(/3954.*(verpakking|inhoud)/);
  });

  it("bevinding 3: --accept 169797 op AH Avocado (eetrijp) weigert met een reden over de variant", () => {
    const body = kaart("AH Avocado (eetrijp)", "25% korting", "per stuk", "0", "0");
    expect(kies(body).text).toBe(ECHT);
    expect(() => kies(body, ["169797"])).toThrow(/169797.*variant/);
  });

  it("bevinding 3: --accept blijft werken bij een passende variant en een ca.-gewicht binnen 10%", () => {
    const r = kies(kaart("AH Rundergehakt", "25% korting", "ca. 500 g", "0", "0"), ["4011"]);
    expect(r.geschreven.map((m) => [m.product.id, m.status, m.bonusPrice])).toEqual([["4011", "twijfel", 4.05]]);
  });

  it("vals alarm: AH Avocado (eetrijp) / 2 stuks is zeker voor 129400 (variant en aantal gelijk)", () => {
    const r = kies(kaart("AH Avocado (eetrijp)", "25% korting", "2 stuks", "0", "0"), ["129400"]);
    expect(r.matches.find((m) => m.product.id === "129400")).toMatchObject({ status: "zeker", bonusPrice: 2.39 });
    expect(r.geschreven.map((m) => m.product.id)).toEqual(["129400"]);
  });
});

describe("planBonusImport, vijfde her-review (echte catalogus)", () => {
  const TODAY = "2026-11-23";
  const kies = (body: string[], accept: string[] = []) => {
    const { week, weekFout, acties } = parseBonusText(["Etos acties", "23 t/m 29 nov", ...body].join("\n"), TODAY);
    return planBonusImport(ECHT, week, acties, TODAY, new Set(accept), weekFout);
  };
  const statusVan = (body: string[], id: string) => kies(body).matches.find((m) => m.product.id === id)?.status;
  const AVOCADO = kaart("AH Avocado", "25% korting", "per stuk", "0", "0");
  const GEHAKT = kaart("AH Rundergehakt", "25% korting", "500 g", "0", "0");

  it("bevinding 1: een korte datumreeks na de teller is geen weekkop; de vorige kaart is uitgesloten, ook met --accept", () => {
    const body = [...AVOCADO, "23 t/m 25 nov"];
    expect(kies(body).text).toBe(ECHT);
    expect(statusVan(body, "169797")).toBe("genegeerd");
    expect(() => kies(body, ["169797"])).toThrow(/169797/);
  });

  it("bevinding 1: een korte datumreeks tussen twee kaarten sluit de vorige én de volgende kaart uit", () => {
    const body = [...AVOCADO, "23 t/m 25 nov", ...GEHAKT];
    expect(kies(body).text).toBe(ECHT);
    expect(statusVan(body, "169797")).toBe("genegeerd");
    expect(statusVan(body, "4011")).toBe("genegeerd");
    expect(() => kies(body, ["4011"])).toThrow(/4011/);
  });

  it("eigenaarsbesluit: ook een geldige tweede weekkop tussen twee kaarten maakt niets schrijfbaar", () => {
    const body = [...AVOCADO, "23 t/m 29 nov", ...GEHAKT];
    const r = kies(body);
    expect(r.text).toBe(ECHT);
    expect(r.geschreven).toEqual([]);
    expect(r.matches.filter((m) => m.status === "zeker")).toEqual([]);
    expect(["twijfel", "genegeerd"]).toContain(statusVan(body, "169797"));
    expect(() => kies(body, ["169797"])).toThrow(/169797/);
    expect(parseBonusText(["Etos acties", "23 t/m 29 nov", ...body].join("\n"), TODAY).weekFout).toMatch(/meer dan één datumregel/);
  });

  it("bevinding 2: --accept 4164 op AH Courgette geel weigert met het afwijkende woord als reden", () => {
    const body = kaart("AH Courgette geel", "25% korting", "per stuk", "0", "0");
    expect(kies(body).text).not.toContain('"id": "4164", "naam": "AH Courgette (per stuk)", "size": 1, "price": 0.85, "bonusPrice"');
    expect(() => kies(body, ["4164"])).toThrow(/4164.*geel/);
  });

  it("bevinding 2: zeker matcht courgette geel nooit op 4164, wel op 225857", () => {
    const body = kaart("AH Courgette geel", "25% korting", "per stuk", "0", "0");
    expect(statusVan(body, "4164")).not.toBe("zeker");
    expect(kies(body, ["225857"]).geschreven.map((m) => [m.product.id, m.status])).toEqual([["225857", "zeker"]]);
  });

  it("bevinding 2: andersom weigert --accept 225857 op AH Courgette (geel ontbreekt)", () => {
    expect(() => kies(kaart("AH Courgette", "25% korting", "per stuk", "0", "0"), ["225857"])).toThrow(/225857.*geel/);
  });

  it("bevinding 3: een vermenigvuldiging in de inhoud wint van ca. 500 g in de naam; --accept 4011 weigert", () => {
    const body = kaart("AH Rundergehakt ca. 500 g", "25% korting", "2 x 250 g", "0", "0");
    expect(kies(body).text).toBe(ECHT);
    expect(() => kies(body, ["4011"])).toThrow(/4011.*(verpakking|inhoud)/);
  });

  it("bevinding 3: een bereik naast ca. 500 g weigert --accept 4011 ook", () => {
    const body = kaart("AH Rundergehakt ca. 500 g", "25% korting", "450-550 g", "0", "0");
    expect(kies(body).text).toBe(ECHT);
    expect(() => kies(body, ["4011"])).toThrow(/4011.*(verpakking|inhoud)/);
  });

  it("controle: ca. 500 g zonder vermenigvuldiging mag met --accept 4011", () => {
    const r = kies(kaart("AH Rundergehakt ca. 500 g", "25% korting", "0", "0"), ["4011"]);
    expect(r.geschreven.map((m) => [m.product.id, m.status, m.bonusPrice])).toEqual([["4011", "twijfel", 4.05]]);
  });
});

describe("planBonusImport, zesde her-review (echte catalogus)", () => {
  const TODAY = "2026-11-23";
  const kies = (body: string[], accept: string[] = [], bestand = ECHT) => {
    const { week, weekFout, acties } = parseBonusText(["Etos acties", "23 t/m 29 nov", ...body].join("\n"), TODAY);
    return planBonusImport(bestand, week, acties, TODAY, new Set(accept), weekFout);
  };

  it("bevinding a: AH Rundergehakt zonder inhoudsregel; --accept 4004,4011,3954 weigert (verpakking onbekend)", () => {
    const body = kaart("AH Rundergehakt", "25% korting", "3.11", "4.15", "0", "0");
    expect(kies(body).text).toBe(ECHT);
    expect(() => kies(body, ["4004", "4011", "3954"])).toThrow(/verpakking/);
    for (const id of ["4004", "4011", "3954"]) expect(() => kies(body, [id])).toThrow(new RegExp(`${id}.*verpakking`));
  });

  it("bevinding a: zonder inhoud is ook een procentactie op één passend product nooit zeker en niet te accepteren", () => {
    const bestand = '{ "producten": { "gehakt": [\n  { "id": "4011", "naam": "AH Rundergehakt 500 g", "size": 500, "price": 5.4 }\n] } }\n';
    const body = kaart("AH Rundergehakt", "25% korting", "3.11", "4.15", "0", "0");
    expect(kies(body, [], bestand).matches.map((m) => m.status)).toEqual(["twijfel"]);
    expect(kies(body, [], bestand).text).toBe(bestand);
    expect(() => kies(body, ["4011"], bestand)).toThrow(/4011.*verpakking onbekend/);
  });

  it("bevinding a: een inhoud die twee van onze producten aanwijst, is niet te accepteren", () => {
    const bestand = '{ "producten": { "kip": [\n  { "id": "1", "naam": "AH Kipfilet 450 g", "size": 450, "price": 5.99 },\n  { "id": "2", "naam": "AH Kipfilet 500 g", "size": 500, "price": 6.49 }\n] } }\n';
    const body = kaart("AH Kipfilet", "25% korting", "ca. 475 g", "0", "0");
    expect(kies(body, [], bestand).matches.map((m) => m.status)).toEqual(["twijfel", "twijfel"]);
    expect(() => kies(body, ["1"], bestand)).toThrow(/1.*precies één/);
    expect(() => kies(body, ["2"], bestand)).toThrow(/2.*precies één/);
  });

  it("bevinding b: voor 6.99 op AH Zalmfilet 310 g schrijft niets op onze AH Zalmfilet ca. 310 g (51335), ook niet met --accept", () => {
    const body = kaart("AH Zalmfilet", "voor 6.99", "6.99", "9.99", "310 g", "0", "0");
    const r = kies(body);
    expect(r.text).toBe(ECHT);
    expect(r.matches.find((m) => m.product.id === "51335")).toMatchObject({ status: "twijfel" });
    expect(r.matches.find((m) => m.product.id === "51335")?.bonusPrice).toBeUndefined();
    expect(() => kies(body, ["51335"])).toThrow(/51335/);
  });

  it("controle bij b: een procentactie op AH Zalmfilet ca. 310 g mag met --accept 51335", () => {
    const r = kies(kaart("AH Zalmfilet", "25% korting", "ca. 310 g", "0", "0"), ["51335"]);
    expect(r.geschreven.map((m) => [m.product.id, m.status, m.bonusPrice])).toEqual([["51335", "twijfel", 7.49]]);
  });

  it("punt 3: Alle Heinz basistomatenproducten 130-520 gram is twijfel voor 378626 (390 g) met 0.99, nooit zeker", () => {
    const body = kaart("Alle Heinz basistomatenproducten 130-520 gram", "voor 0.99");
    const r = kies(body);
    expect(r.matches.map((m) => [m.product.id, m.status, m.bonusPrice])).toEqual([["378626", "twijfel", 0.99]]);
    expect(r.text).toBe(ECHT);
    const geschreven = kies(body, ["378626"]);
    expect(geschreven.text).toContain('"id": "378626", "naam": "Heinz Tomaten blokjes naturel 390 g", "size": 1, "price": 1.35, "bonusPrice": 0.99, "bonusGeldigVanaf": "2026-11-23", "bonusGeldigTot": "2026-11-29"');
  });

  it("punt 3: buiten het bereik, een ander merk of een ander naamwoord is geen kandidaat", () => {
    expect(kies(kaart("Alle Heinz basistomatenproducten 130-300 gram", "voor 0.99")).matches).toEqual([]);
    expect(kies(kaart("Alle Mutti basistomatenproducten 130-520 gram", "voor 0.99")).matches).toEqual([]);
    expect(kies(kaart("Alle Heinz ketchupproducten 130-520 gram", "voor 0.99")).matches).toEqual([]);
  });

  it.each([
    [kaart("Alle Heinz basistomatenproducten 130-520 gram", "2 voor 1.50")],
    [kaart("Alle Heinz basistomatenproducten 130-520 gram", "1+1 gratis")],
    [kaart("Alle Heinz basistomatenproducten 130-520 gram*", "voor 0.99", "*M.u.v. biologisch")],
    [kaart("Alle Heinz basistomatenproducten 130-520 gram", "voor 0.99", "op=op")],
  ])("punt 3: --accept 378626 weigert bij meerstuks of een voorwaarde (%j)", (body) => {
    expect(kies(body).text).toBe(ECHT);
    expect(() => kies(body, ["378626"])).toThrow(/378626/);
  });

  it("punt 2: zonder geldige week weigeren --accept en het schrijven, met de reden", () => {
    const { week, weekFout, acties } = parseBonusText(["Etos acties", ...kaart("AH Avocado", "25% korting", "per stuk", "0", "0")].join("\n"), TODAY);
    expect(week).toBeNull();
    const r = planBonusImport(ECHT, week, acties, TODAY, new Set(), weekFout);
    expect(r.text).toBe(ECHT);
    expect(r.matches.find((m) => m.product.id === "169797")).toMatchObject({ status: "twijfel", reden: expect.stringMatching(/geen weekkop/) });
    expect(() => planBonusImport(ECHT, week, acties, TODAY, new Set(["169797"]), weekFout)).toThrow(/169797.*geen weekkop/);
  });
});

describe("planBonusImport, echte plaktekst van 16 t/m 22 nov 2026 (fixture, echte catalogus)", () => {
  const TODAY = "2026-11-16";
  const FIXTURE = readFileSync(join(process.cwd(), "src", "lib", "__fixtures__", "ah-bonus-2026-11-16.txt"), "utf8");
  const kies = (accept: string[] = []) => {
    const { week, weekFout, acties } = parseBonusText(FIXTURE, TODAY);
    return planBonusImport(ECHT, week, acties, TODAY, new Set(accept), weekFout);
  };

  it("de week komt uit de ene kop bovenaan", () => {
    expect(parseBonusText(FIXTURE, TODAY)).toMatchObject({ week: { vanaf: "2026-11-16", tot: "2026-11-22" } });
    expect(parseBonusText(FIXTURE, TODAY).weekFout).toBeUndefined();
  });

  it("de echte kaarten worden goed gelezen (schoon, meerstuks, uitgesloten)", () => {
    const acties = parseBonusText(FIXTURE, TODAY).acties;
    const vind = (naam: string) => acties.find((a) => a.naam === naam);
    expect(vind("AH Witlof")).toMatchObject({ soort: "enkel-prijs", actieprijs: 1.49, normalePrijs: 2.29, inhoud: "4 stuks" });
    expect(vind("AH Witlof")?.uitgesloten).toBeUndefined();
    expect(vind("AH Bakkersbrood Les Pains Bastille heel")?.uitgesloten).toBeUndefined();
    expect(vind("Rivella 4-pack")).toMatchObject({ soort: "enkel-prijs", inhoud: "4 x 1,5 l" });
    expect(vind("Alle Omo wasmiddelen")).toMatchObject({ soort: "meerstuks", uitgesloten: expect.any(String) });
    expect(vind("AH Stoofvlees")).toMatchObject({ soort: "onbekend", uitgesloten: expect.stringMatching(/gewicht/) });
    expect(vind("AH Conica premium p13")?.uitgesloten).toBeTruthy();
    expect(vind("AH Gemengde bloemen germini")?.uitgesloten).toBeTruthy();
    expect(vind("Alle Arla Protein gekoelde zuivel")).toMatchObject({ voetnoot: true, uitgesloten: expect.any(String) });
    expect(vind("Alle Campina yoghurt literpakken en kwark")?.uitgesloten).toMatch(/meerstuks/);
    expect(acties.map((a) => a.naam)).not.toContain("Red Bull Energy drink juneberry 12-pack");
    expect(acties.map((a) => a.naam)).not.toContain("AH Aftelkalender");
  });

  it("exacte uitkomst: 0 zeker, 6 twijfel, 0 genegeerd; niets geschreven", () => {
    const r = kies();
    expect(r.matches.map((m) => [m.product.id, m.status, m.bonusPrice ?? null])).toEqual([
      ["395946", "twijfel", null],
      ["4102", "twijfel", null],
      ["4004", "twijfel", 3.99],
      ["4011", "twijfel", null],
      ["3954", "twijfel", null],
      ["378626", "twijfel", 0.99],
    ]);
    expect(r.geschreven).toEqual([]);
    expect(r.text).toBe(ECHT);
  });

  /** Variant van de echte tekst: dezelfde kopie, met een kleine wijziging erin. */
  const variant = (tekst: string, accept: string[] = []) => {
    const { week, weekFout, acties } = parseBonusText(tekst, TODAY);
    return planBonusImport(ECHT, week, acties, TODAY, new Set(accept), weekFout);
  };
  const OVEN = "AH Ovenspecialiteiten\n2 voor 12.00\nAH Ovenspecialiteiten\n";
  const GEHAKT_KAART = "AH Rundergehakt 300 g\nvoor 3.99\nAH Rundergehakt 300 g\n\n3.99\n\n4.69\n\n300 g\n\n0\n0\n";
  /** De armbandadvertentie bevat "gratis" (een voorwaardewoord): die sluit de kaart ervoor uit. Voor de controle een neutrale tekst. */
  const NEUTRALE_AD = (tekst: string) => tekst.replace("Een gratis armband met betekenis", "Een mooie armband met betekenis");
  /** De vier hero-blokken bovenaan wisselen elke week; zonder die blokken is de kop helemaal bekend (voor controles en varianten). */
  const ZONDER_HERO = (tekst: string) => {
    const regels = tekst.split("\n");
    const van = regels.indexOf("16 t/m 22 nov") + 1;
    const tot = regels.indexOf("Mijn Bonus Box");
    return [...regels.slice(0, van), ...regels.slice(tot)].join("\n");
  };
  /** Gehaktkaart met onze catalogusnaam, kop zonder hero: 4004 is hier zeker (controle hieronder). */
  const BASIS = ZONDER_HERO(FIXTURE.replaceAll("AH Mager rundergehakt 300g", "AH Rundergehakt 300 g"));
  const zekerVoor4004 = (r: ReturnType<typeof variant>) => r.matches.find((m) => m.product.id === "4004")?.status === "zeker";

  it("controle: met onze catalogusnaam op de gehaktkaart is 4004 zeker (de varianten hieronder testen dus echt iets)", () => {
    expect(FIXTURE).toContain(OVEN);
    expect(zekerVoor4004(variant(BASIS))).toBe(true);
    expect(zekerVoor4004(variant(NEUTRALE_AD(ZONDER_HERO(FIXTURE.replace(OVEN, GEHAKT_KAART)))))).toBe(true);
    // Met de echte armbandtekst ("gratis") is de kaart ervoor al uitgesloten.
    expect(zekerVoor4004(variant(ZONDER_HERO(FIXTURE.replace(OVEN, GEHAKT_KAART))))).toBe(false);
  });

  it("eindreview 1: een tweede datumregel in een ander formaat boven het menu maakt niets schrijfbaar", () => {
    const tekst = BASIS.replace(
      "Bonus per afdeling",
      "vrijdag 20 november t/m zondag 22 november\nBonus per afdeling",
    );
    const r = variant(tekst);
    expect(zekerVoor4004(r)).toBe(false);
    expect(r.matches.filter((m) => m.status === "zeker")).toEqual([]);
    expect(r.text).toBe(ECHT);
    expect(() => variant(tekst, ["4004"])).toThrow(/4004/);
    expect(parseBonusText(tekst, TODAY).weekFout).toMatch(/datum/);
  });

  it("eindreview 2: een voorwaarde tussen de teller en een advertentie sluit de kaart ervoor uit", () => {
    const tekst = NEUTRALE_AD(ZONDER_HERO(FIXTURE.replace(OVEN, `${GEHAKT_KAART}\nExclusief voor AH Premium\n`)));
    const r = variant(tekst);
    expect(zekerVoor4004(r)).toBe(false);
    expect(r.text).toBe(ECHT);
    expect(() => variant(tekst, ["4004"])).toThrow(/4004/);
    expect(parseBonusText(tekst, TODAY).acties.find((a) => a.naam === "AH Rundergehakt 300 g")?.uitgesloten).toMatch(/Premium/);
  });

  it("controle codex: zonder hero en met onze catalogusnaam is 4004 zeker", () => {
    expect(zekerVoor4004(variant(BASIS))).toBe(true);
  });

  it("codex: een onbekende regel in de kop (de wisselende hero-tekst) maakt alles hooguit twijfel, --accept mag wel", () => {
    const tekst = FIXTURE.replaceAll("AH Mager rundergehakt 300g", "AH Rundergehakt 300 g");
    const r = variant(tekst);
    expect(zekerVoor4004(r)).toBe(false);
    expect(r.matches.find((m) => m.product.id === "4004")).toMatchObject({ status: "twijfel", bonusPrice: 3.99, reden: expect.stringMatching(/kop/) });
    expect(r.text).toBe(ECHT);
    expect(variant(tekst, ["4004"]).geschreven.map((m) => [m.product.id, m.bonusPrice])).toEqual([["4004", 3.99]]);
    expect(zekerVoor4004(variant(BASIS.replace("Bonus per afdeling", "Alleen deze week voor leden\nBonus per afdeling")))).toBe(false);
  });

  it.each([["t/m zon."], ["vrijdag 20-november"], ["t/m zo"], ["t/m zat."], ["20-nov."], ["vr. 20"]])(
    "codex 1: datumregel %j boven het menu maakt niets schrijfbaar",
    (regel) => {
      const tekst = BASIS.replace("Bonus per afdeling", `${regel}\nBonus per afdeling`);
      const r = variant(tekst);
      expect(zekerVoor4004(r)).toBe(false);
      expect(r.text).toBe(ECHT);
      expect(() => variant(tekst, ["4004"])).toThrow(/4004/);
      expect(parseBonusText(tekst, TODAY).week).toBeNull();
    },
  );

  it.each([["Alleen voor AH Premium"], ["Exclusief voor leden"], ["Gratis met de app"]])(
    "codex 2: %j direct boven de tweede Advertentie sluit de kaart vóór de advertenties uit",
    (regel) => {
      const zonder = NEUTRALE_AD(ZONDER_HERO(FIXTURE.replace(OVEN, GEHAKT_KAART)));
      expect(zekerVoor4004(variant(zonder))).toBe(true);
      const tekst = zonder.replace("Controleer postcode\n", `Controleer postcode\n${regel}\n`);
      expect(tekst).toContain(regel);
      const r = variant(tekst);
      expect(r.matches.filter((m) => m.status === "zeker").map((m) => m.product.id)).not.toContain("4004");
      expect(parseBonusText(tekst, TODAY).acties.filter((a) => a.naam === "AH Rundergehakt 300 g").every((a) => a.uitgesloten)).toBe(true);
    },
  );

  /** Codex-variant A: "Vr. – 20" als advertentie boven het menu. */
  const VARIANT_A = (tekst: string) => tekst.replace("Bonus per afdeling", "Vr. – 20\nAdvertentie\nBonus per afdeling");
  /** Codex-variant B: gehaktkaart vóór de echte armbandadvertentie, en een ledenvoorwaarde boven de tweede advertentie. */
  const VARIANT_B = (tekst: string) =>
    tekst.replace(OVEN, GEHAKT_KAART).replace("Controleer postcode\n", "Controleer postcode\nUitsluitend voor Bonuskaartleden\n");

  it("nooit automatisch: --apply zonder --accept schrijft niets, ook niet bij een zekere kaart of de Codex-varianten", () => {
    for (const tekst of [BASIS, VARIANT_A(BASIS), VARIANT_B(ZONDER_HERO(FIXTURE)), VARIANT_A(FIXTURE), VARIANT_B(FIXTURE)]) {
      const r = variant(tekst);
      expect(r.text).toBe(ECHT);
      expect(r.geschreven).toEqual([]);
    }
    expect(zekerVoor4004(variant(BASIS))).toBe(true);
  });

  it("nooit automatisch: --accept op een zeker id (aanbevolen) schrijft het wel", () => {
    const r = variant(BASIS, ["4004"]);
    expect(r.geschreven.map((m) => [m.product.id, m.status, m.bonusPrice])).toEqual([["4004", "zeker", 3.99]]);
    expect(r.text).toContain('"id": "4004", "naam": "AH Rundergehakt 300 g", "size": 300, "price": 4.15, "bonusPrice": 3.99, "bonusGeldigVanaf": "2026-11-16", "bonusGeldigTot": "2026-11-22"');
  });

  it("nooit automatisch: de Codex-varianten met --accept 4004 weigeren (uitgesloten kaart of mager past niet)", () => {
    expect(() => variant(VARIANT_A(FIXTURE), ["4004"])).toThrow(/4004.*mager/);
    expect(() => variant(VARIANT_B(FIXTURE), ["4004"])).toThrow(/4004.*(uitgesloten|mager)/);
    expect(parseBonusText(VARIANT_B(FIXTURE), TODAY).acties.find((a) => a.naam === "AH Rundergehakt 300 g")?.uitgesloten).toBeTruthy();
  });

  it("--accept 378626 schrijft Heinz voor 0.99 met de week; --accept 4004 (mager rundergehakt) weigert", () => {
    const r = kies(["378626"]);
    expect(r.geschreven.map((m) => [m.product.id, m.bonusPrice])).toEqual([["378626", 0.99]]);
    expect(r.text).toContain('"bonusPrice": 0.99, "bonusGeldigVanaf": "2026-11-16", "bonusGeldigTot": "2026-11-22"');
    expect(() => kies(["4004"])).toThrow(/4004.*mager/);
  });
});

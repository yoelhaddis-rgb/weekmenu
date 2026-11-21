import { describe, expect, it } from "vitest";
import { parseBonusText } from "./bonus";

/** Ingekorte kop uit de echte tekst van ah.nl/bonus (week 9 t/m 15 nov 2026). */
const HEAD = [
  "Ga naar hoofdinhoud",
  "Mijn Albert Heijn Premium voor €17.99 per jaar",
  "10% op Bio & AH Terra assortiment",
  "Producten",
  "Bonus",
  "Meer",
  "Deze week in de Bonus",
  "",
  "9 t/m 15 nov",
  "",
  "Gratis bezorging",
  "11 aanbiedingen",
  "Bonus per afdeling",
  "Groente, aardappelen",
  "Vlees",
  "Gall & Gall acties",
  "Etos acties",
  "Groente, aardappelen",
].join("\n");

/**
 * Eén kaart zoals in de echte tekst: naam / actieregel(s) of label / naam nog eens / staart (prijzen, inhoud, "0", "0").
 */
const kaart = (naam: string, kop: string | string[], ...staart: string[]) => [naam, ...(Array.isArray(kop) ? kop : [kop]), naam, ...staart];
/** Lege regels ertussen, zoals in de echte plaktekst. */
const tekst = (...lines: (string | string[])[]) => "\n\n" + lines.flat().join("\n\n");
const parse = (body: string, today = "2026-11-15") => parseBonusText(HEAD + body, today);
const first = (body: string) => parse(body).acties[0];

describe("parseBonusText, weekbereik", () => {
  it("leest 9 t/m 15 nov als maandag t/m zondag van het huidige jaar", () => {
    expect(parse("").week).toEqual({ vanaf: "2026-11-09", tot: "2026-11-15" });
  });

  it("zet de einddatum in het nieuwe jaar bij een jaarwisseling", () => {
    const text = HEAD.replace("9 t/m 15 nov", "28 dec t/m 3 jan");
    expect(parseBonusText(text, "2026-12-28").week).toEqual({ vanaf: "2026-12-28", tot: "2027-01-03" });
  });

  it("zet de begindatum in het vorige jaar als we al in januari zijn", () => {
    const text = HEAD.replace("9 t/m 15 nov", "28 dec t/m 3 jan");
    expect(parseBonusText(text, "2027-01-02").week).toEqual({ vanaf: "2026-12-28", tot: "2027-01-03" });
  });

  it("geeft null zonder weekbereik, met een reden", () => {
    const r = parseBonusText("niets bijzonders", "2026-11-15");
    expect(r.week).toBeNull();
    expect(r.weekFout).toMatch(/geen weekkop/);
  });
});

describe("parseBonusText, soorten", () => {
  it("voor 3.49 met normale prijs en inhoud is enkel-prijs", () => {
    expect(first(tekst(kaart("AH Gemengd gehakt", "voor 3.49", "3.49", "4.59", "500 g", "0", "0")))).toMatchObject({
      naam: "AH Gemengd gehakt",
      actietekst: "voor 3.49",
      soort: "enkel-prijs",
      actieprijs: 3.49,
      normalePrijs: 4.59,
      inhoud: "500 g",
    });
  });

  it("25% korting is enkel-procent", () => {
    expect(first(tekst(kaart("Alle AH Zaanlander", "25% korting")))).toMatchObject({
      naam: "Alle AH Zaanlander",
      soort: "enkel-procent",
      procent: 25,
    });
  });

  it("10% korting met twee prijzen en ca.-inhoud", () => {
    expect(first(tekst(kaart("AH Varkenshaas", "10% korting", "5.40", "6.00", "ca. 480 g", "0", "0")))).toMatchObject({
      soort: "enkel-procent",
      procent: 10,
      actieprijs: 5.4,
      normalePrijs: 6,
      inhoud: "ca. 480 g",
    });
  });

  it("€1 korting is enkel-korting", () => {
    expect(first(tekst(kaart("AH Uit eigen keuken stamppotten 500 gram", "€1 korting")))).toMatchObject({
      soort: "enkel-korting",
      kortingEuro: 1,
    });
  });

  it("€2.50 korting is enkel-korting met decimalen", () => {
    expect(first(tekst(kaart("AH Amaryllisboeket", "€2.50 korting", "Alleen in de winkel", "10.00", "12.50", "per stuk", "0", "0")))).toMatchObject({
      soort: "enkel-korting",
      kortingEuro: 2.5,
    });
  });

  it.each([["2 voor 4.00"], ["3 voor 6.00"], ["1+1 gratis"], ["2+1 gratis"], ["1+2 gratis"], ["2e halve prijs"]])("%s is meerstuks", (actie) => {
    expect(first(tekst(kaart("Alle Mutti", actie)))).toMatchObject({ soort: "meerstuks", uitgesloten: expect.any(String) });
  });

  it("een staffel (2 stuks 17.99 / 1 stuk 9.99, echte Omo-kaart) is meerstuks: nooit een bonus", () => {
    expect(first(tekst(kaart("Alle Omo wasmiddelen", ["2 stuks 17.99", "1 stuk 9.99"])))).toMatchObject({
      naam: "Alle Omo wasmiddelen",
      soort: "meerstuks",
      actietekst: "2 stuks 17.99 / 1 stuk 9.99",
      uitgesloten: expect.any(String),
    });
    expect(first(tekst(kaart("Alle AH Gekoelde maaltijdverspakketten", ["2 stuks 35%", "1 stuk 25%"]))).soort).toBe("meerstuks");
  });

  it("3 stuks 7.99 / 2 stuks 5.99 (geen enkelstuks-deel) is meerstuks", () => {
    expect(first(tekst(kaart("Alle Karvan Cévitam", ["3 stuks 7.99", "2 stuks 5.99"]))).soort).toBe("meerstuks");
  });

  it("meerstuks met enkelstuksprijs eronder houdt de gewone prijs als normalePrijs", () => {
    const a = first(tekst(kaart("AH Ananas eetrijp", "2 voor 4.00", "2.19", "per stuk", "0", "0")));
    expect(a).toMatchObject({ soort: "meerstuks", normalePrijs: 2.19, inhoud: "per stuk" });
    expect(a.actieprijs).toBeUndefined();
  });

  it("bezorgacties zijn bezorging; hun 'hele week' sluit de volgende kaart niet uit", () => {
    const { acties } = parse(
      tekst(
        kaart("Spa: gratis bezorging bij 12 euro", "gratis bezorging bij 12 euro", "hele week"),
        kaart("Jazz appels: 2 euro korting op bezorging", "€2 bezorgkorting", "hele week"),
        kaart("AH Witlof", "voor 1.49", "1.49", "2.29", "4 stuks", "0", "0"),
      ),
    );
    expect(acties.map((a) => a.soort)).toEqual(["bezorging", "bezorging", "enkel-prijs"]);
    expect(acties[2].uitgesloten).toBeUndefined();
  });

  it.each([["100 gram 1.79"], ["per 100 gram 1.59"]])("prijs per gewicht (%s) is onbekend en uitgesloten", (actie) => {
    expect(first(tekst(kaart("AH Stoofvlees", actie, "8.95", "9.99", "ca. 500 g", "0", "0")))).toMatchObject({
      soort: "onbekend",
      uitgesloten: expect.stringMatching(/gewicht/),
    });
  });

  it("een onbekende regel in de kop (kale 'Bonus') sluit de kaart uit; navigatie levert geen acties", () => {
    expect(first(tekst(kaart("AH Mini kerstster in glaasje", ["Bonus", "25% korting"]))).uitgesloten).toBeTruthy();
    expect(parseBonusText("Producten\nBonus\nMeer\nOnline bestellen", "2026-11-15").acties).toEqual([]);
  });

  it("een kaart zonder actieregel (alleen Feestfavoriet) levert geen actie", () => {
    expect(parse(tekst(kaart("AH Aftelkalender", "Feestfavoriet", "1.89", "50 g", "0", "0"))).acties).toEqual([]);
  });

  it("een blok met op=op krijgt toch zijn naam", () => {
    expect(first(tekst(kaart("Hallmark hangpakjes kerst", "2+1 gratis", "op=op")))).toMatchObject({
      naam: "Hallmark hangpakjes kerst",
      soort: "meerstuks",
    });
  });

  it("een voetnoot (*M.u.v. ...) wordt onthouden en sluit uit", () => {
    expect(first(tekst(kaart("Alle AH Goudse kaas in stukken van de zelfbedieningsafdeling*", "25% korting", "*M.u.v. grootverpakkingen")))).toMatchObject({
      soort: "enkel-procent",
      voetnoot: true,
      uitgesloten: expect.any(String),
    });
  });
});

describe("parseBonusText, looptijd en voorwaarden", () => {
  it("een kaart zonder looptijdregel is gewoon enkelstuks: de week komt uit de kop", () => {
    const a = first(tekst(kaart("AH Varkenshaas", "25% korting")));
    expect(a).toMatchObject({ soort: "enkel-procent", week: { vanaf: "2026-11-09", tot: "2026-11-15" } });
    expect(a.uitgesloten).toBeUndefined();
  });

  it.each([["Vandaag"], ["Morgen"], ["t/m 17 nov"], ["Nog 1 dag"], ["Nog 3 dagen"], ["Vanaf donderdag"], ["hele week"]])(
    "looptijd %s in een productkaart sluit uit",
    (timing) => {
      expect(first(tekst(kaart("AH Gemengd gehakt", "voor 3.49", timing, "3.49", "4.59", "500 g", "0", "0"))).uitgesloten).toBeTruthy();
      expect(first(tekst(kaart("AH Varkenshaas", ["25% korting", timing]))).uitgesloten).toBeTruthy();
    },
  );

  it.each([["vanaf 2 stuks"], ["Premium"], ["alleen online"], ["op=op"], ["Online only"], ["online"]])("voorwaarde-regel %s zet de voorwaarde-vlag", (regel) => {
    expect(first(tekst(kaart("AH Varkenshaas", "25% korting", regel)))).toMatchObject({ soort: "enkel-procent", voorwaarde: true });
  });

  it("een gewoon blok heeft geen voorwaarde-vlag", () => {
    expect(first(tekst(kaart("AH Varkenshaas", "25% korting", "5.40", "6.00", "ca. 480 g", "0", "0"))).voorwaarde).toBeUndefined();
  });

  it("onmogelijke weekdatums geven null in plaats van een crash", () => {
    const text = HEAD.replace("9 t/m 15 nov", "31 t/m 6 nov");
    expect(parseBonusText(text, "2026-11-15").week).toBeNull();
  });
});

describe("parseBonusText, ruis en secties", () => {
  it("negeert navigatie, advertenties en uitgelicht-regels", () => {
    const { acties } = parse(
      tekst(
        kaart("Alle AH Quiches en pies", ["uitgelicht", "1+1 gratis"]),
        ["Een gratis armband met betekenis", "Maak het verschil", "Advertentie"],
        kaart("AH Spruitjes", "voor 0.89", "0.89", "1.49", "500 g", "0", "0"),
      ),
    );
    expect(acties.map((a) => a.naam)).toEqual(["Alle AH Quiches en pies", "AH Spruitjes"]);
    expect(acties[1].uitgesloten).toBeUndefined();
  });

  it("laat Gall & Gall- en Etos-acties weg", () => {
    const { acties } = parse(
      tekst(
        kaart("AH Spruitjes", "voor 0.89", "0.89", "1.49", "500 g", "0", "0"),
        "Gall & Gall acties",
        kaart("Rode wijn", "2e halve prijs", "11.68", "15.58"),
        "Etos acties",
        kaart("Bio-Oil", "1+1 gratis", "13.99", "27.98"),
      ),
    );
    expect(acties.map((a) => a.naam)).toEqual(["AH Spruitjes"]);
  });

  it("neemt AH-acties weer mee na een nieuwe AH-afdelingskop", () => {
    const { acties } = parse(tekst("Etos acties", kaart("Bio-Oil", "1+1 gratis"), "Vlees", kaart("AH Gemengd gehakt", "voor 3.49", "3.49", "4.59", "500 g")));
    expect(acties.map((a) => a.naam)).toEqual(["AH Gemengd gehakt"]);
  });

  it("de afdelingen in het menu worden niet als acties gezien", () => {
    expect(parse("").acties).toEqual([]);
  });
});

describe("standaard weigeren (Opus her-review)", () => {
  it.each(["Bonus Box", "Mijn Bonus Box", "bij aankoop van 2", "extra voordelig met Premium", "2e stuk"])(
    "een onbekende regel na de inhoud (%s) maakt het een voorwaarde",
    (line) => {
      expect(first(tekst(kaart("Mutti Passata", "25% korting", "500 g", line, "Groente, aardappelen")))).toMatchObject({ voorwaarde: true });
    },
  );

  it.each(["Premium", "Bonus Box"])("een onbekend label in de kop (%s) maakt het een voorwaarde", (label) => {
    expect(first(tekst(kaart("Mutti Passata", [label, "25% korting"], "500 g")))).toMatchObject({ voorwaarde: true });
  });

  it("Premium in de naam is een voorwaarde", () => {
    expect(first(tekst(kaart("Mutti Passata Premium", "25% korting", "500 g")))).toMatchObject({ voorwaarde: true });
  });

  it("een gewoon blok gevolgd door de volgende kaart blijft zonder voorwaarde", () => {
    const a = first(tekst(kaart("Mutti Passata", "25% korting", "500 g", "0", "0"), kaart("AH Rauwkost", "2 voor 4.00")));
    expect(a).toMatchObject({ soort: "enkel-procent" });
    expect(a.voorwaarde).toBeUndefined();
  });
});

describe("parseBonusText, Codex-review: actieblokken", () => {
  it("gesplitste staffel (2 stuks 35% / 25% korting) is één meerstuks-blok, nooit een bonus", () => {
    const acties = parse(tekst(kaart("AH Avocado", ["2 stuks 35%", "25% korting"], "per stuk"))).acties;
    expect(acties).toHaveLength(1);
    expect(acties[0]).toMatchObject({ naam: "AH Avocado", soort: "meerstuks" });
  });

  it.each([["vanaf 2 stuks"], ["Bonus Box"], ["Premium"]])("voorwaarde na het product (%s) zet uitgesloten met reden", (regel) => {
    expect(first(tekst(kaart("AH Avocado", "25% korting", "per stuk", regel))).uitgesloten).toBeTruthy();
    expect(first(tekst(kaart("AH Avocado", "25% korting", "per stuk"))).uitgesloten).toBeUndefined();
  });

  it.each([["16 t/m 29 nov"], ["17 t/m 23 nov"], ["10 t/m 16 nov"], ["9 t/m 22 nov"]])("weekbereik %s is geen maandag t/m zondag: geen week", (bereik) => {
    expect(parseBonusText(HEAD.replace("9 t/m 15 nov", bereik), "2026-11-15").week).toBeNull();
  });
});

describe("parseBonusText, standaard weigeren: alleen de vaste vorm is schrijfbaar", () => {
  const schoon = (a: { soort: string; voorwaarde?: boolean; uitgesloten?: string }) =>
    a.soort.startsWith("enkel") && a.voorwaarde === undefined && a.uitgesloten === undefined;

  it("controle: naam, actie, naam, prijzen, inhoud en teller is schoon en hoort bij de week van de kop", () => {
    const a = first(tekst(kaart("AH Avocado", "25% korting", "1.09", "1.45", "per stuk", "0", "0")));
    expect(schoon(a)).toBe(true);
    expect(a.week).toEqual({ vanaf: "2026-11-09", tot: "2026-11-15" });
  });

  it("bevinding 1: looptijd tussen twee actieregels splitst de staffel niet", () => {
    const acties = parse(tekst(kaart("AH Avocado", ["2 stuks 35%", "hele week", "25% korting"]))).acties;
    expect(acties).toHaveLength(1);
    expect(acties[0]).toMatchObject({ naam: "AH Avocado", soort: "meerstuks" });
    expect(acties[0].uitgesloten).toBeTruthy();
  });

  it("bevinding 1: een looptijd in een productkaart is niet schrijfbaar", () => {
    expect(schoon(first(tekst(kaart("AH Avocado", "25% korting", "hele week", "hele week"))))).toBe(false);
  });

  it.each([
    ["bij aankoop van 2 na het product", tekst(kaart("AH Avocado", "25% korting", "per stuk", "bij aankoop van 2"))],
    ["Bonus Box in de kop", tekst(kaart("AH Avocado", ["Bonus Box", "25% korting"], "per stuk"))],
    ["voorwaarde in de naam", tekst(kaart("AH Avocado (bij aankoop van 2)", "25% korting", "per stuk"))],
    ["per 2 in de naam", tekst(kaart("AH Avocado per 2", "25% korting", "per stuk"))],
    ["voetnoot", tekst(kaart("AH Avocado", "25% korting", "per stuk", "*M.u.v. biologisch"))],
    ["met je Bonuskaart", tekst(kaart("AH Avocado", "25% korting", "met je Bonuskaart"))],
    ["alleen in de app", tekst(kaart("AH Avocado", "25% korting", "alleen in de app"))],
    ["max 2 per klant", tekst(kaart("AH Avocado", "25% korting", "max 2 per klant"))],
    ["t/m 4 stuks", tekst(kaart("AH Avocado", "25% korting", "t/m 4 stuks"))],
  ])("bevinding 2: %s sluit de actie uit (ook niet met --accept)", (_, body) => {
    expect(first(body).uitgesloten).toBeTruthy();
  });

  it("bevinding 2: Kies alternatief in de kaart sluit uit", () => {
    expect(first(tekst(kaart("AH Avocado", "25% korting", "per stuk", "Kies alternatief"))).uitgesloten).toBeTruthy();
  });

  it.each([["Vandaag"], ["Morgen"], ["t/m woensdag"]])("bevinding 3: looptijd %s is nooit schrijfbaar", (timing) => {
    expect(first(tekst(kaart("AH Avocado", ["25% korting", timing], "per stuk"))).uitgesloten).toBeTruthy();
  });
});

describe("parseBonusText, derde her-review: elke regel in en rond de kaart moet begrepen zijn", () => {
  const schoon = (a: { soort: string; voorwaarde?: boolean; uitgesloten?: string }) =>
    a.soort.startsWith("enkel") && a.voorwaarde === undefined && a.uitgesloten === undefined;

  it("bevinding 1: Bonus Box tussen staffel en actie is nooit een productnaam; het blok is uitgesloten", () => {
    const { acties } = parse(tekst(kaart("AH Avocado", ["2 stuks 35%", "Bonus Box", "25% korting"], "per stuk")));
    expect(acties.map((a) => a.naam)).not.toContain("Bonus Box");
    expect(acties.every((a) => a.uitgesloten !== undefined)).toBe(true);
  });

  it.each(["bij afname van 2 stuks", "afname 2", "2 stuks", "vanaf 3"])("bevinding 1: %s na een schoon blok sluit uit", (regel) => {
    expect(first(tekst(kaart("AH Avocado", "25% korting", "per stuk", regel))).uitgesloten).toBeTruthy();
  });

  it("bevinding 1: een voorwaarde na de teller van de vorige kaart sluit ook deze kaart uit", () => {
    const { acties } = parse(
      tekst(kaart("AH Spruitjes", "voor 0.89", "0.89", "1.49", "500 g", "0", "0"), "bij afname van 2 stuks", kaart("AH Avocado", "25% korting", "per stuk")),
    );
    expect(acties[1]).toMatchObject({ naam: "AH Avocado" });
    expect(acties[1].uitgesloten).toBeTruthy();
  });

  it("bevinding 1: een voorwaarde in een open staart (zonder teller) telt voor beide kaarten", () => {
    const { acties } = parse(tekst(kaart("AH Avocado", "25% korting", "per stuk", "bij afname van 2 stuks"), kaart("AH Spruitjes", "voor 0.89", "500 g")));
    expect(acties.map((a) => [a.naam, Boolean(a.uitgesloten)])).toEqual([["AH Avocado", true], ["AH Spruitjes", true]]);
  });

  it("bevinding 1: onbekende tekst tussen twee kaarten sluit beide uit (witte lijst)", () => {
    const { acties } = parse(
      tekst(kaart("AH Spruitjes", "voor 0.89", "0.89", "1.49", "500 g", "0", "0"), "Kies alternatief", kaart("AH Avocado", "25% korting", "per stuk")),
    );
    expect(acties.map((a) => Boolean(a.uitgesloten))).toEqual([true, true]);
  });

  it("bevinding 2: bijzondere spaties in de kaart worden gewone spaties", () => {
    expect(schoon(first(tekst(kaart("AH Avocado", "25% korting", "per stuk"))))).toBe(true);
  });

  it("vals alarm: twee schone kaarten na elkaar zijn allebei schoon (met teller)", () => {
    const { acties } = parse(
      tekst(kaart("AH Avocado", "25% korting", "1.09", "1.45", "per stuk", "0", "0"), kaart("AH Spruitjes", "voor 0.89", "0.89", "1.49", "500 g", "0", "0")),
    );
    expect(acties.map((a) => [a.naam, schoon(a)])).toEqual([["AH Avocado", true], ["AH Spruitjes", true]]);
  });

  it("echte vorm: twee kaarten zonder prijzen en teller (zoals op ah.nl) zijn allebei schoon", () => {
    const { acties } = parse(tekst(kaart("AH Avocado", "25% korting"), kaart("AH Spruitjes", "voor 0.89")));
    expect(acties.map((a) => [a.naam, schoon(a)])).toEqual([["AH Avocado", true], ["AH Spruitjes", true]]);
  });

  it("de inhoudsregel na de tweede prijs hoort nog bij de kaart", () => {
    expect(first(tekst(kaart("AH Gemengd gehakt", "voor 3.49", "3.49", "4.59", "500 g", "0", "0")))).toMatchObject({ inhoud: "500 g", normalePrijs: 4.59 });
  });
});

describe("parseBonusText, voorwaarde na de teller", () => {
  it("een voorwaarde tussen het einde van een kaart en de volgende kaart sluit beide uit", () => {
    const { acties } = parse(
      tekst(
        kaart("AH Avocado", "25% korting", "1.09", "1.45", "per stuk", "0", "0"),
        "bij afname van 2 stuks",
        kaart("AH Spruitjes", "voor 0.89", "0.89", "1.49", "500 g", "0", "0"),
      ),
    );
    expect(acties.map((a) => [a.naam, Boolean(a.uitgesloten)])).toEqual([["AH Avocado", true], ["AH Spruitjes", true]]);
  });
});

describe("parseBonusText, vierde her-review: witte lijst per kaart", () => {
  it("op=op na de teller sluit de kaart uit", () => {
    expect(first(tekst(kaart("AH Avocado", "25% korting", "per stuk", "0", "0", "op=op"))).uitgesloten).toMatch(/op=op/);
  });

  it("Exclusief voor Bonus Box in de staart van de kaart ervoor sluit ook deze kaart uit", () => {
    const { acties } = parse(tekst(kaart("AH Mango", "2 stuks 35%", "Exclusief voor Bonus Box"), kaart("AH Avocado", "25% korting", "per stuk", "0", "0")));
    expect(acties.map((a) => Boolean(a.uitgesloten))).toEqual([true, true]);
  });

  it("de inhoudsregel gaat door de hoeveelheidsparser (2x500g); een tweede inhoudsregel sluit uit", () => {
    expect(first(tekst(kaart("AH Rundergehakt", "25% korting", "2x500g", "0", "0")))).toMatchObject({ inhoud: "2x500g" });
    expect(first(tekst(kaart("AH Rundergehakt", "25% korting", "2x500g", "0", "0"))).uitgesloten).toBeUndefined();
    expect(first(tekst(kaart("AH Avocado", "25% korting", "per stuk", "2 stuks", "0", "0"))).uitgesloten).toBeTruthy();
  });
});

describe("parseBonusText, eigenaarsbesluit: één weekkop bovenaan", () => {
  const AVOCADO = kaart("AH Avocado", "25% korting", "1.09", "1.45", "per stuk", "0", "0");
  const SPRUITJES = kaart("AH Spruitjes", "voor 0.89", "0.89", "1.49", "500 g", "0", "0");
  const geenWeek = (body: string) => {
    const r = parse(body);
    expect(r.week).toBeNull();
    expect(r.weekFout).toBeTruthy();
    expect(r.acties.every((a) => a.week === undefined)).toBe(true);
    return r;
  };

  it.each([
    ["30 nov. t/m 6 dec.", "2026-11-28", { vanaf: "2026-11-30", tot: "2026-12-06" }],
    ["16 t/m 22 nov 2026", "2026-11-15", { vanaf: "2026-11-16", tot: "2026-11-22" }],
    ["16 t/m 22 nov", "2026-11-15", { vanaf: "2026-11-16", tot: "2026-11-22" }],
    ["28 december t/m 3 januari", "2026-12-28", { vanaf: "2026-12-28", tot: "2027-01-03" }],
  ])("de weekkop %j wordt herkend", (kop, today, week) => {
    expect(parseBonusText(HEAD.replace("9 t/m 15 nov", kop) + tekst(AVOCADO), today)).toMatchObject({ week, acties: [{ week }] });
  });

  it("een tweede weekkop tussen de kaarten: geen week, geen enkele actie heeft een week (reviewerbevinding)", () => {
    expect(geenWeek(tekst(AVOCADO, "16 t/m 22 nov", SPRUITJES)).weekFout).toMatch(/meer dan één/);
  });

  it.each([["30 nov. t/m 6 dec."], ["23 t/m 25 nov 2026"], ["23 t/m 25 nov"], ["16-22 nov"]])(
    "een andere datumreeks (%j) waar dan ook maakt de week ongeldig",
    (reeks) => {
      geenWeek(tekst(AVOCADO, reeks, SPRUITJES));
      geenWeek(tekst(kaart("AH Avocado", "25% korting", `geldig ${reeks}`, "per stuk", "0", "0")));
      geenWeek(tekst(AVOCADO, "Advertentie", `Kerstpakket ${reeks}`, "Advertentie"));
    },
  );

  it.each([
    ["vrijdag 20 november t/m zondag 22 november"],
    ["t/m zondag"],
    ["Vanaf 18 nov."],
    ["Geldig tot 22 november"],
    ["t/m november"],
    ["za 21 nov"],
    ["t/m zon."],
    ["vrijdag 20-november"],
    ["ma.23"],
    ["sept"],
  ])("eindreview 1: elke andere datumregel (%j) maakt de week ongeldig", (regel) => {
    expect(parseBonusText(`${regel}\n${HEAD}${tekst(AVOCADO)}`, "2026-11-15")).toMatchObject({ week: null, weekFout: expect.stringMatching(/datum/) });
    expect(parse(tekst(AVOCADO, regel, SPRUITJES)).week).toBeNull();
  });

  it.each([["Alle Reus wasmiddelen t/m 23 wasbeurten en Fleuril t/m 54 wasbeurten"], ["Alle Nutrilon 800 gram 2 t/m 5*"]])(
    "eindreview 1: %j is geen datumregel; de week blijft geldig",
    (naam) => {
      expect(parse(tekst(kaart(naam, "1+2 gratis"), AVOCADO)).week).toEqual({ vanaf: "2026-11-09", tot: "2026-11-15" });
    },
  );

  it("een datumreeks in de tekst vóór de kop telt ook", () => {
    expect(parseBonusText(`Actie 23 t/m 25 nov\n${HEAD}${tekst(AVOCADO)}`, "2026-11-15").week).toBeNull();
  });

  it("zonder kop bovenaan maar met een kop onder de eerste kaart: geen week", () => {
    const r = parseBonusText(`Etos acties\n${tekst(AVOCADO, "9 t/m 15 nov", SPRUITJES)}`, "2026-11-15");
    expect(r.week).toBeNull();
    expect(r.weekFout).toMatch(/bovenaan/);
  });

  it("controle: alleen de ene kop bovenaan geeft alle kaarten dezelfde week", () => {
    const r = parse(tekst(AVOCADO, SPRUITJES));
    expect(r.acties.map((a) => a.week)).toEqual([
      { vanaf: "2026-11-09", tot: "2026-11-15" },
      { vanaf: "2026-11-09", tot: "2026-11-15" },
    ]);
  });
});

describe("parseBonusText, eigenaarsbesluit: neutrale en uitsluitende regels", () => {
  const schoon = (a: { soort: string; uitgesloten?: string }) => a.soort.startsWith("enkel") && a.uitgesloten === undefined;

  it("een afdelingskop (Diepvries) in de staart is neutraal", () => {
    expect(schoon(first(tekst(kaart("Alle Dr. Oetker Ristorante", ["uitgelicht", "voor 2.99"], "Diepvries"), kaart("AH Witlof", "voor 1.49"))))).toBe(true);
    const twee = parse(tekst(kaart("AH Bakkersbrood", "voor 1.49", "Diepvries"), kaart("AH Witlof", "voor 1.49"))).acties;
    expect(twee.map(schoon)).toEqual([true, true]);
  });

  it.each([["Alleen in de winkel"], ["Vers uit onze oven"], ["uitgelicht"], ["Feestfavoriet"]])("%s is neutraal, in de kop en in de staart", (regel) => {
    expect(schoon(first(tekst(kaart("AH Bakkersbrood", [regel, "voor 1.49"], "1.49", "2.29", "per stuk", "0", "0"))))).toBe(true);
    expect(schoon(first(tekst(kaart("AH Bakkersbrood", "voor 1.49", regel, "1.49", "2.29", "per stuk", "0", "0"))))).toBe(true);
    const twee = parse(tekst(kaart("AH Bakkersbrood", "voor 1.49", regel), kaart("AH Witlof", "voor 1.49"))).acties;
    expect(twee.map(schoon)).toEqual([true, true]);
  });

  it.each([["Kies alternatief"], ["Uit het assortiment"], ["op=op"], ["online"], ["*M.u.v. voordeelpack"], ["bij aankoop van 2"]])(
    "%s sluit uit, in de kop en in de staart",
    (regel) => {
      expect(first(tekst(kaart("AH Bakkersbrood", [regel, "voor 1.49"], "1.49", "per stuk"))).uitgesloten).toBeTruthy();
      expect(first(tekst(kaart("AH Bakkersbrood", "voor 1.49", regel, "1.49", "per stuk", "0", "0"))).uitgesloten).toBeTruthy();
    },
  );

  it("een voetnoot onder een naam met * sluit alleen die kaart uit; zonder * ook de volgende", () => {
    const met = parse(tekst(kaart("Alle Croky*", "voor 1.49", "*M.u.v. voordeelpack"), kaart("AH Witlof", "voor 1.49"))).acties;
    expect(met.map(schoon)).toEqual([false, true]);
    const zonder = parse(tekst(kaart("Alle Croky", "voor 1.49", "*M.u.v. voordeelpack"), kaart("AH Witlof", "voor 1.49"))).acties;
    expect(zonder.map(schoon)).toEqual([false, false]);
  });

  it("een advertentieblok is neutraal en sluit de kaart ervoor af", () => {
    const { acties } = parse(
      tekst(
        kaart("AH Ovenspecialiteiten", "voor 5.99"),
        ["Een mooie armband met betekenis", "Maak het verschil", "Advertentie"],
        kaart("AH Witlof", "voor 1.49", "1.49", "4 stuks", "0", "0"),
      ),
    );
    expect(acties.map(schoon)).toEqual([true, true]);
  });

  it.each([["Een gratis armband met betekenis"], ["Exclusief voor AH Premium"], ["Alleen met je Bonuskaart"], ["op=op"], ["Voor leden"], ["Zie de voorwaarden"], ["Word lid"], ["Actie loopt t / m zondag"]])(
    "eindreview 2: een voorwaarde (%j) in of vlak boven een advertentieblok sluit de kaart ervoor uit",
    (regel) => {
      const { acties } = parse(
        tekst(kaart("AH Ovenspecialiteiten", "voor 5.99", "5.99", "7.99", "0", "0"), [regel, "Maak het verschil", "Advertentie"], kaart("AH Witlof", "voor 1.49")),
      );
      expect(schoon(acties[0])).toBe(false);
    },
  );

  it("prijzen na een advertentie horen bij geen kaart: de volgende kaart is uitgesloten", () => {
    const { acties } = parse(tekst(kaart("AH Ovenspecialiteiten", "voor 5.99"), ["Probeer nu", "Advertentie", "3.99"], kaart("AH Witlof", "voor 1.49")));
    expect(acties.map(schoon)).toEqual([true, false]);
  });

  it("een voorwaarde vlak boven een advertentie hoort niet bij de advertentie", () => {
    const { acties } = parse(tekst(kaart("AH Ovenspecialiteiten", "voor 5.99"), ["bij aankoop van 2", "Probeer nu", "Advertentie"], kaart("AH Witlof", "voor 1.49")));
    expect(acties[0].uitgesloten).toBeTruthy();
  });
});

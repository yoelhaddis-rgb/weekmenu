import { describe, expect, it } from "vitest";
import {
  applyPriceUpdates,
  applyCheck,
  applySeenDates,
  isVerified,
  priceStats,
  compareToSnapshot,
  parseAhRaw,
  updatablePrice,
  type CheckResult,
  type SnapshotProduct,
} from "./pricecheck";

describe("parseAhRaw, nieuw formaat van ah.nl", () => {
  const NAV = "Bonus 10% op Bio & AH Terra assortiment Mijn Bonus Box Terug naar overzicht ";
  const TAIL = " Voeg toe Na bezorging minimaal 5 dagen houdbaar Bonus Mijn Bonus Box korting";

  it("leest een gewoon product en haalt het merk niet dubbel in de naam", () => {
    const parsed = parseAhRaw(`${NAV}Alles van AH AH Tomaten 500 g Prijs per KG € 3,78 1 . 89${TAIL}`);

    expect(parsed).toMatchObject({ price: 1.89, normalPrice: null, size: "500 g", name: "AH Tomaten", actie: null });
  });

  it("haalt het dubbele merk met twee woorden weg", () => {
    const parsed = parseAhRaw("Alles van AH Biologisch AH Biologisch Spaghetti 500 g Prijs per KG € 1,38 0 . 69 Voeg toe");

    expect(parsed).toMatchObject({ price: 0.69, size: "500 g", name: "AH Biologisch Spaghetti" });
  });

  it("leest een product per stuk", () => {
    const parsed = parseAhRaw(`${NAV}Alles van AH AH Paprika rood per stuk 1 . 29${TAIL}`);

    expect(parsed).toMatchObject({ price: 1.29, size: "per stuk", name: "AH Paprika rood", actie: null });
  });

  it("leest stuks zonder gewicht en stuks met gewicht", () => {
    expect(parseAhRaw("Alles van AH AH Knoflook 2 stuks 1 . 29 Voeg toe")).toMatchObject({
      price: 1.29,
      name: "AH Knoflook",
      size: "2 stuks",
    });
    expect(parseAhRaw("Alles van AH AH Tortilla naturel wraps medium 8 stuks 320 g Prijs per KG € 2,94 0 . 94 Voeg toe")).toMatchObject({
      price: 0.94,
      name: "AH Tortilla naturel wraps medium",
      size: "320 g",
    });
  });

  it("leest liters en een merk van een ander huis", () => {
    expect(parseAhRaw("Alles van AH AH Ketjap manis 0,5 l Prijs per LT € 2,96 1 . 48 Voeg toe")).toMatchObject({
      price: 1.48,
      size: "0,5 l",
      name: "AH Ketjap manis",
    });
    expect(parseAhRaw("Alles van De Zaanse Hoeve De Zaanse Hoeve Mild 45+ geraspt 200 g Prijs per KG € 10,25 2 . 05 Voeg toe")).toMatchObject({
      price: 2.05,
      name: "De Zaanse Hoeve Mild 45+ geraspt",
    });
  });

  it("negeert het achtervoegsel los", () => {
    const parsed = parseAhRaw("Alles van AH AH Olijfolie mild 250 ml Prijs per LT € 11,96 2 . 99 los Voeg toe");

    expect(parsed).toMatchObject({ price: 2.99, size: "250 ml", name: "AH Olijfolie mild", actie: null });
  });

  it("vindt een meer-stuks-actie in het productblok", () => {
    const parsed = parseAhRaw(
      "Alles van AH 2 voor 2.49 AH Spinazie kleinverpakking 200 g Normale prijs per KG € 8,45 Vandaag 1 . 69 Voeg toe Na bezorging minimaal 2 dagen houdbaar",
    );

    expect(parsed).toMatchObject({ price: 1.69, name: "AH Spinazie kleinverpakking", actie: "2 voor 2.49", loopt: "Vandaag" });
    expect(compareToSnapshot({ id: "1", naam: "AH Spinazie kleinverpakking 200 g", price: 1.69 }, parsed)).toMatchObject({
      status: "actie",
      betrouwbaar: true,
    });
  });

  it("pakt bij twee prijzen de gewone prijs via de eenheidsprijs, in beide volgordes", () => {
    const a = parseAhRaw("Alles van AH 2 voor 2.49 AH Spinazie kleinverpakking 200 g Normale prijs per KG € 8,45 t/m zondag 1 . 69 1 . 27 Voeg toe");
    expect(a).toMatchObject({ price: 1.27, normalPrice: 1.69 });
    const b = parseAhRaw("Alles van AH AH Spinazie kleinverpakking 200 g Normale prijs per KG € 8,45 t/m zondag 1 . 27 1 . 69 Voeg toe");
    expect(b).toMatchObject({ price: 1.27, normalPrice: 1.69 });
  });

  it("neemt geen normale prijs aan als de eenheidsprijs er niet bij past", () => {
    const parsed = parseAhRaw("Alles van AH AH Spinazie kleinverpakking 200 g Normale prijs per KG € 8,45 t/m zondag 1 . 27 0 . 99 Voeg toe");

    expect(parsed?.normalPrice).toBeNull();
  });

  it("zoekt de prijs niet voorbij Voeg toe, Niet leverbaar of Anderen kochten ook", () => {
    expect(parseAhRaw("Alles van AH AH Tomaten 500 g Niet leverbaar Anderen kochten ook AH Appels 1 kg 1 . 99")).toBeNull();
    expect(parseAhRaw("Alles van AH AH Tomaten 500 g Prijs per KG € 3,78 Anderen kochten ook AH Appels 1 kg 1 . 99")).toBeNull();
  });

  it("valt met Alles van niet terug op het oude pad over de hele pagina", () => {
    expect(parseAhRaw("Alles van AH AH Tomaten 500 g Niet leverbaar Elders op de pagina 3 . 45 en meer")).toBeNull();
  });

  it("herkent Vanaf maandag na de eenheidsprijs", () => {
    const parsed = parseAhRaw("Alles van AH AH Tomaten 500 g Normale prijs per KG € 3,78 Vanaf maandag 1 . 89 Voeg toe");

    expect(parsed).toMatchObject({ price: 1.89, beginntLater: true });
    expect(parsed?.actie).not.toBeNull();
  });

  it("vindt geen actie in navigatietekst of in de rest van de pagina", () => {
    const parsed = parseAhRaw(`${NAV}Alles van AH AH Tomaten 500 g Prijs per KG € 3,78 1 . 89${TAIL}`);

    expect(parsed?.actie).toBeNull();
    expect(parsed?.beginntLater).toBe(false);
    expect(parsed?.loopt).toBeNull();
  });
});

describe("parseAhRaw", () => {
  it("leest prijs, inhoud en naam van een gewone productpagina", () => {
    const parsed = parseAhRaw("Terug Alles van AH 1 . 79 500 g AH Tomaten 500 g · Prijs per KG € 3,58");

    expect(parsed).toMatchObject({ price: 1.79, size: "500 g", name: "AH Tomaten", actie: null });
  });

  it("leest een product dat per stuk wordt verkocht", () => {
    const parsed = parseAhRaw("Terug Alles van AH Biologisch 1 . 69 per stuk AH Biologisch Aubergine per stuk");

    expect(parsed).toMatchObject({ price: 1.69, size: "per stuk", name: "AH Biologisch Aubergine", actie: null });
  });

  it("leest een verpakking met een aantal stuks", () => {
    const parsed = parseAhRaw("Terug Alles van AH 1 . 39 2 stuks AH Knoflook 2 stuks ");

    expect(parsed).toMatchObject({ price: 1.39, size: "2 stuks", name: "AH Knoflook" });
  });

  it("markeert een 2e-halve-prijsactie die later begint", () => {
    const parsed = parseAhRaw(
      "Terug Alles van Grand' Italia 2e halve prijs 1 . 49 500 g Grand' Italia Spaghetti tradizionali 500 g · Normale prijs per KG € 2,98 Vanaf maandag",
    );

    expect(parsed?.price).toBe(1.49);
    expect(parsed?.actie).toMatch(/halve prijs/);
    expect(parsed?.beginntLater).toBe(true);
  });

  it("markeert een 2-voor-actie en neemt niet de actiesom voor de prijs", () => {
    const parsed = parseAhRaw("Terug Alles van AH 2 voor 1.19 0 . 99 per stuk AH Aubergine per stuk Vanaf maandag");

    expect(parsed?.price).toBe(0.99);
    expect(parsed?.actie).toMatch(/2 voor/);
    expect(parsed?.beginntLater).toBe(true);
  });

  it("leest een actie die nu loopt: actieprijs, gewone prijs en wanneer hij eindigt", () => {
    const parsed = parseAhRaw(
      "Terug Alles van AH voor 3.99 3 . 99 4.49 300 g AH Scharrel kipfilet 2 stuks 300 g · Normale prijs per KG € 14,97 Vandaag",
    );

    expect(parsed).toMatchObject({
      price: 3.99,
      normalPrice: 4.49,
      size: "300 g",
      name: "AH Scharrel kipfilet 2 stuks",
      beginntLater: false,
      loopt: "Vandaag",
    });
    expect(parsed?.actie).toMatch(/voor 3\.99/);
  });

  it("heeft zonder actie geen gewone prijs of looptijd", () => {
    const parsed = parseAhRaw("Terug Alles van AH 1 . 79 500 g AH Tomaten 500 g · Prijs per KG € 3,58");
    expect(parsed?.normalPrice).toBeNull();
    expect(parsed?.loopt).toBeNull();
  });

  it("leest een einddatum van een actie", () => {
    const parsed = parseAhRaw("Terug Alles van AH 25% korting 1 . 49 1.99 400 g AH Tomaten 400 g t/m zondag");
    expect(parsed).toMatchObject({ price: 1.49, normalPrice: 1.99, loopt: "t/m zondag" });
  });

  it("geeft null bij een lege of onleesbare pagina", () => {
    expect(parseAhRaw("")).toBeNull();
    expect(parseAhRaw("Terug Alles van AH Pagina niet gevonden")).toBeNull();
  });
});

const product = (over: Partial<SnapshotProduct> = {}): SnapshotProduct => ({
  id: "4088",
  naam: "AH Tomaten",
  price: 1.79,
  ...over,
});

describe("compareToSnapshot", () => {
  const parsed = (raw: string) => parseAhRaw(raw)!;

  it("meldt ok als prijs en naam kloppen", () => {
    const result = compareToSnapshot(product(), parsed("Terug Alles van AH 1 . 79 500 g AH Tomaten 500 g"));
    expect(result.status).toBe("ok");
  });

  it("meldt een prijswijziging met oude en nieuwe prijs", () => {
    const result = compareToSnapshot(product(), parsed("Terug Alles van AH 1 . 99 500 g AH Tomaten 500 g"));
    expect(result).toMatchObject({ status: "prijs", oud: 1.79, nieuw: 1.99 });
  });

  it("past een grote prijssprong niet automatisch toe", () => {
    const result = compareToSnapshot(product(), parsed("Terug Alles van AH 3 . 99 500 g AH Tomaten 500 g"));
    expect(result.status).toBe("controle");
  });

  it("meldt een andere productnaam, ook als de prijs gelijk is", () => {
    const result = compareToSnapshot(
      product({ id: "159760", naam: "AH Spaghetti", price: 0.69 }),
      parsed("Terug Alles van AH Biologisch 0 . 69 500 g AH Biologisch Spaghetti 500 g"),
    );
    expect(result).toMatchObject({ status: "naam", nieuweNaam: "AH Biologisch Spaghetti" });
  });

  it("negeert de inhoud en haakjes in de naam van onze snapshot", () => {
    const result = compareToSnapshot(
      product({ naam: "AH Terra Zwarte bonen 400 g", price: 1.05 }),
      parsed("Terug Alles van AH 1 . 05 400 g AH Terra Zwarte bonen 400 g"),
    );
    expect(result.status).toBe("ok");
  });

  it("negeert een toevoeging tussen haakjes in onze snapshot", () => {
    const result = compareToSnapshot(
      product({ naam: "AH Gele uien (3 stuks)", price: 0.89 }),
      parsed("Terug Alles van AH 0 . 89 3 stuks AH Gele uien 3 stuks"),
    );
    expect(result.status).toBe("ok");
  });

  it("meldt een actie, ook als de prijs gelijk is, zodat een bonus niet ongemerkt blijft", () => {
    const result = compareToSnapshot(
      product({ id: "4180", naam: "AH Aubergine", price: 0.99 }),
      parsed("Terug Alles van AH 2 voor 1.19 0 . 99 per stuk AH Aubergine per stuk Vanaf maandag"),
    );
    expect(result.status).toBe("actie");
  });

  it("vergelijkt bij een lopende actie de gewone prijs met onze snapshot, niet de actieprijs", () => {
    const result = compareToSnapshot(
      product({ id: "533083", naam: "AH Scharrel kipfilet 300 g", price: 4.49 }),
      parsed("Terug Alles van AH voor 3.99 3 . 99 4.49 300 g AH Scharrel kipfilet 2 stuks 300 g · Normale prijs per KG € 14,97 Vandaag"),
    );

    expect(result).toMatchObject({ status: "actie", oud: 4.49, nieuw: 4.49, actiePrijs: 3.99, loopt: "Vandaag" });
  });

  it("meldt een gewone prijswijziging ook als er een actie loopt", () => {
    const result = compareToSnapshot(
      product({ id: "533083", naam: "AH Scharrel kipfilet 300 g", price: 4.29 }),
      parsed("Terug Alles van AH voor 3.99 3 . 99 4.49 300 g AH Scharrel kipfilet 2 stuks 300 g · Normale prijs per KG € 14,97 Vandaag"),
    );

    expect(result).toMatchObject({ status: "actie", oud: 4.29, nieuw: 4.49 });
  });

  it("meldt een pagina die niet te lezen was", () => {
    expect(compareToSnapshot(product(), null).status).toBe("leeg");
  });
});

describe("applyPriceUpdates", () => {
  const file = `{
  "producten": {
    "tomaten": [
      { "id": "4088", "naam": "AH Tomaten", "size": 500, "price": 1.79 },
      { "id": "4137", "naam": "AH Cherrytomaten", "size": 250, "price": 1.19, "primary": false }
    ]
  }
}
`;

  it("past alleen de prijs van het gevraagde product aan en laat de rest staan", () => {
    const out = applyPriceUpdates(file, { "4137": 1.29 });

    expect(out).toContain('{ "id": "4137", "naam": "AH Cherrytomaten", "size": 250, "price": 1.29, "primary": false }');
    expect(out).toContain('{ "id": "4088", "naam": "AH Tomaten", "size": 500, "price": 1.79 }');
  });

  it("schrijft een prijs met twee decimalen op zoals het bestand ze kent", () => {
    expect(applyPriceUpdates(file, { "4088": 2 })).toContain('"price": 2 }');
  });

  it("weigert een id dat niet in het bestand staat", () => {
    expect(() => applyPriceUpdates(file, { "999": 1 })).toThrow("999");
  });

  it("weigert een ongeldige prijs", () => {
    expect(() => applyPriceUpdates(file, { "4088": -1 })).toThrow("prijs");
    expect(() => applyPriceUpdates(file, { "4088": Number.NaN })).toThrow("prijs");
  });
});

describe("isVerified", () => {
  const r = (status: CheckResult["status"]): CheckResult => ({ id: "1", status });
  const actie = (over: Partial<CheckResult>): CheckResult => ({ id: "1", status: "actie", oud: 1, nieuw: 1, betrouwbaar: true, ...over });

  it("is waar als de prijs in het bestand nu klopt: onveranderd, bijgewerkt of een betrouwbare actie", () => {
    expect(isVerified(r("ok"))).toBe(true);
    expect(isVerified({ id: "1", status: "prijs", oud: 1, nieuw: 1.1 })).toBe(true);
    expect(isVerified(actie({}))).toBe(true);
    expect(isVerified(actie({ nieuw: 1.1 }))).toBe(true);
  });

  it("is onwaar als een mens moet kijken", () => {
    expect(isVerified(r("leeg"))).toBe(false);
    expect(isVerified(r("controle"))).toBe(false);
    expect(isVerified(r("naam"))).toBe(false);
    expect(isVerified(actie({ betrouwbaar: false, nieuw: 0.79, oud: 1.05 }))).toBe(false);
    // Ook bij gelijke prijs: een onbetrouwbare actie (bv. twee prijzen op de pagina) zet de datum niet op vandaag.
    expect(isVerified(actie({ betrouwbaar: false, nieuw: 1, oud: 1 }))).toBe(false);
    expect(isVerified(actie({ nieuw: 3, oud: 1 }))).toBe(false);
  });
});

describe("applySeenDates", () => {
  const text = [
    "{",
    '  "producten": {',
    '    "tomaat": [',
    '      { "id": "4088", "naam": "AH Tomaten", "size": 500, "price": 1.79, "gezien": "2026-10-05" },',
    '      { "id": "55", "naam": "Tomaat", "size": 1, "price": 1, "primary": false, "gezien": "2026-10-05" }',
    "    ]",
    "  }",
    "}",
    "",
  ].join("\n");

  it("zet alleen de genoemde producten op de datum", () => {
    const out = applySeenDates(text, ["4088"], "2026-11-14");
    expect(out).toContain('"id": "4088", "naam": "AH Tomaten", "size": 500, "price": 1.79, "gezien": "2026-11-14"');
    expect(out).toContain('"id": "55", "naam": "Tomaat", "size": 1, "price": 1, "primary": false, "gezien": "2026-10-05"');
  });

  it("voegt gezien toe aan een product dat het nog niet had, op dezelfde regel", () => {
    const without = text.replace(', "gezien": "2026-10-05" }', " }");
    const out = applySeenDates(without, ["4088"], "2026-11-14");
    expect(out).toContain('"price": 1.79, "gezien": "2026-11-14" },');
  });

  it("weigert een onbekend id, een ongeldig id of een ongeldige datum", () => {
    expect(() => applySeenDates(text, ["999"], "2026-11-14")).toThrow("999");
    expect(() => applySeenDates(text, ["4088"], "gisteren")).toThrow("datum");
    expect(() => applySeenDates(text, ["4\\d"], "2026-11-14")).toThrow("id");
  });
});

describe("applyCheck (--apply)", () => {
  const text = [
    '      { "id": "1", "naam": "A", "size": 1, "price": 1, "gezien": "2026-10-05" },',
    '      { "id": "2", "naam": "B", "size": 1, "price": 2, "gezien": "2026-10-05" },',
    '      { "id": "3", "naam": "C", "size": 1, "price": 3, "gezien": "2026-10-05" },',
    '      { "id": "4", "naam": "D", "size": 1, "price": 4, "gezien": "2026-10-05" },',
    '      { "id": "5", "naam": "E", "size": 1, "price": 5, "gezien": "2026-10-05" },',
    "",
  ].join("\n");
  const results: CheckResult[] = [
    { id: "1", status: "ok" },
    { id: "2", status: "prijs", oud: 2, nieuw: 2.2 },
    { id: "3", status: "leeg" },
    { id: "4", status: "controle", oud: 4, nieuw: 9 },
    // product 5 stond niet in de invoer
  ];

  it("zet gezien op vandaag voor gelezen producten, ook als de prijs gelijk bleef, en voor niemand anders", () => {
    const { text: out, seen, prices } = applyCheck(text, results, "2026-11-14");
    expect(seen.sort()).toEqual(["1", "2"]);
    expect(prices).toEqual({ "2": 2.2 });
    expect(out).toContain('"id": "1", "naam": "A", "size": 1, "price": 1, "gezien": "2026-11-14"');
    expect(out).toContain('"price": 2.2, "gezien": "2026-11-14"');
    for (const id of ["3", "4", "5"]) {
      expect(out).toContain(`"id": "${id}"`);
      expect(out.split("\n").find((l) => l.includes(`"id": "${id}"`))).toContain('"gezien": "2026-10-05"');
    }
  });
});

describe("priceStats", () => {
  const products = [
    { id: "a1", ingredient: "tomaat", naam: "Tomaat hoofd", gezien: "2026-11-14" },
    { id: "a2", ingredient: "tomaat", naam: "Tomaat terugval", gezien: "2026-10-01" },
    { id: "b1", ingredient: "ui", naam: "Ui", gezien: "2026-10-01" },
    { id: "c1", ingredient: "rijst", naam: "Rijst", gezien: "2026-11-10" },
  ];
  const recipes = [
    { ingredienten: [{ id: "tomaat" }, { id: "ui" }] },
    { ingredienten: [{ id: "tomaat" }, { id: "rijst" }] },
    { ingredienten: [{ id: "tomaat" }] },
  ];

  it("geeft per product de leeftijd in dagen", () => {
    const { rows } = priceStats(products, recipes, "2026-11-15");
    expect(rows.map((r) => [r.id, r.ageDays])).toEqual([["a1", 1], ["a2", 45], ["b1", 45], ["c1", 5]]);
  });

  it("weegt het aandeel verse hoofdproducten naar het aantal recepten met het ingrediënt", () => {
    // hoofdproducten: tomaat (3 recepten, vers), ui (1, oud), rijst (1, vers, 5 dagen) -> 4 van 5
    const stats = priceStats(products, recipes, "2026-11-15");
    expect(stats.mainProducts).toBe(3);
    expect(stats.mainFresh).toBe(2);
    expect(stats.weightedFreshShare).toBeCloseTo(4 / 5);
  });

  it("telt het terugvalproduct niet mee en alleen producten jonger dan 7 dagen als vers", () => {
    const recipe = [{ ingredienten: [{ id: "ui" }] }];
    const old = { ...products[2], id: "b2", gezien: "2026-10-01" };
    const six = priceStats([{ ...products[2], gezien: "2026-11-09" }, old], recipe, "2026-11-15");
    expect(six.weightedFreshShare).toBe(1);
    expect(six.mainProducts).toBe(1);
    expect(priceStats([{ ...products[2], gezien: "2026-11-08" }], recipe, "2026-11-15").weightedFreshShare).toBe(0);
  });

  it("crasht niet op een product zonder gezien en telt het als oud", () => {
    const stats = priceStats([{ id: "x", ingredient: "ui", naam: "Ui" }], [{ ingredienten: [{ id: "ui" }] }], "2026-11-15");
    expect(stats.rows[0].ageDays).toBeGreaterThan(365);
    expect(stats.weightedFreshShare).toBe(0);
  });

  it("geeft 0 als geen enkel hoofdproduct in een recept voorkomt", () => {
    expect(priceStats(products, [], "2026-11-15").weightedFreshShare).toBe(0);
  });
});

describe("updatablePrice", () => {
  const snap = (price: number) => product({ id: "7", naam: "AH Aubergine", price });
  const run = (price: number, raw: string) => updatablePrice(compareToSnapshot(snap(price), parseAhRaw(raw)));

  it("neemt een gewone prijswijziging over", () => {
    expect(run(1.79, "Terug Alles van AH 1 . 99 500 g AH Aubergine 500 g")).toBe(1.99);
  });

  it("neemt niets over als de prijs gelijk is", () => {
    expect(run(1.79, "Terug Alles van AH 1 . 79 500 g AH Aubergine 500 g")).toBeNull();
  });

  it("neemt bij een lopende actie de doorgestreepte gewone prijs over", () => {
    expect(run(4.29, "Terug Alles van AH voor 3.99 3 . 99 4.49 300 g AH Aubergine 300 g Vandaag")).toBe(4.49);
  });

  // FBB-73: bij stuks is de gewone prijs niet via een eenheidsprijs te controleren; een mens bevestigt de wijziging.
  it("neemt bij een 2-voor-actie op een stuksproduct een gewijzigde prijs niet automatisch over", () => {
    expect(run(1.05, "Terug Alles van AH 2 voor 1.19 0 . 99 per stuk AH Aubergine per stuk Vanaf maandag")).toBeNull();
  });

  it("neemt niets over als niet duidelijk is of de getoonde prijs de actieprijs is", () => {
    expect(run(1.79, "Terug Alles van AH Bonus 1 . 29 500 g AH Aubergine 500 g")).toBeNull();
  });

  it("neemt een grote sprong niet automatisch over", () => {
    expect(run(1.79, "Terug Alles van AH 3 . 99 500 g AH Aubergine 500 g")).toBeNull();
  });

  it("neemt niets over bij een andere naam of onleesbare pagina", () => {
    expect(run(1.79, "Terug Alles van AH 1 . 99 500 g AH Biologisch Aubergine 500 g")).toBeNull();
    expect(run(1.79, "")).toBeNull();
  });
});

describe("pricecheck, twee prijzen in het nieuwe formaat (FBB-69 review)", () => {
  const snap = (price: number, naam: string) => ({ id: "1", naam, price });

  it("neemt nooit automatisch een prijs over als er twee prijzen staan zonder actietekst", () => {
    const parsed = parseAhRaw("Alles van AH AH Komkommer per stuk 0 . 64 0 . 85 Voeg toe");
    expect(parsed?.tweePrijzen).toBe(true);
    const result = compareToSnapshot(snap(0.85, "AH Komkommer"), parsed);
    expect(updatablePrice(result)).toBeNull();
  });

  it("neemt nooit automatisch een prijs over bij twee prijzen naast een gewone (niet-normale) eenheidsprijs", () => {
    const parsed = parseAhRaw("Alles van AH 25% korting AH Kokosmelk 200 g Prijs per KG € 6,35 1 . 27 1 . 69 Voeg toe");
    const result = compareToSnapshot(snap(1.69, "AH Kokosmelk"), parsed);
    expect(updatablePrice(result)).toBeNull();
  });

  it("ook niet als de eenheidsprijs de normale prijs aanwijst: twee prijzen gaan altijd langs een mens", () => {
    const parsed = parseAhRaw("Alles van AH AH Spinazie kleinverpakking 200 g Normale prijs per KG € 8,45 t/m zondag 1 . 27 1 . 69 Voeg toe");
    const result = compareToSnapshot(snap(1.59, "AH Spinazie kleinverpakking"), parsed);
    expect(updatablePrice(result)).toBeNull();
  });

  it("geeft geen terugval op het oude pad als de inhoud niet vlak voor de prijs staat", () => {
    expect(parseAhRaw("Bonus Alles van AH AH Tomaten 1 . 89 Voeg toe Anderen kochten ook")).toBeNull();
  });

  it("leest een product met het woord Kies in de naam", () => {
    expect(parseAhRaw("Alles van AH AH Kies maar mix 200 g Prijs per KG € 9,95 1 . 99 Voeg toe")).toMatchObject({ price: 1.99 });
  });
});

describe("pricecheck, tekst na de prijs en eenheidsprijscontrole (Fable-review)", () => {
  const snap = (price: number) => ({ id: "1", naam: "AH Spinazie kleinverpakking", price });
  const block = (after: string) => `Alles van AH AH Spinazie kleinverpakking 200 g Prijs per KG € 6,35 1 . 27 ${after} Voeg toe`;

  it.each(["1.69", "was 1 . 69", "25% korting"])("neemt niets automatisch over als na de prijs nog %s staat", (after) => {
    const result = compareToSnapshot(snap(1.69), parseAhRaw(block(after)));
    expect(updatablePrice(result)).toBeNull();
    expect(isVerified(result)).toBe(false);
  });

  it("vertrouwt een meer-stuks-actie niet als de eenheidsprijs de getoonde prijs tegenspreekt", () => {
    const parsed = parseAhRaw("Alles van AH 2 voor 2.49 AH Spinazie kleinverpakking 200 g Normale prijs per KG € 8,45 Vandaag 1 . 49 Voeg toe");
    const result = compareToSnapshot(snap(1.69), parsed);
    expect(updatablePrice(result)).toBeNull();
    expect(isVerified(result)).toBe(false);
  });

  it("vertrouwt een meer-stuks-actie wel als de eenheidsprijs klopt", () => {
    const parsed = parseAhRaw("Alles van AH 2 voor 2.49 AH Spinazie kleinverpakking 200 g Normale prijs per KG € 8,45 Vandaag 1 . 69 Voeg toe");
    expect(isVerified(compareToSnapshot(snap(1.69), parsed))).toBe(true);
  });
});

describe("pricecheck, restpunten FBB-73", () => {
  const aubergine = (price: number) => ({ id: "4180", naam: "AH Aubergine", price });
  const stuks = (prijs: string) => `Alles van AH 2 voor 1.19 AH Aubergine per stuk ${prijs} Voeg toe`;

  it("neemt bij een stuksproduct met meer-stuks-actie een gewijzigde prijs niet automatisch over", () => {
    const result = compareToSnapshot(aubergine(1.05), parseAhRaw(stuks("1 . 09")));
    expect(result.status).toBe("actie");
    expect(updatablePrice(result)).toBeNull();
    expect(isVerified(result)).toBe(false);
  });

  it("bevestigt bij een stuksproduct met meer-stuks-actie wel een ongewijzigde prijs", () => {
    expect(isVerified(compareToSnapshot(aubergine(1.09), parseAhRaw(stuks("1 . 09"))))).toBe(true);
  });

  it("geldt ook voor een verpakking van een aantal stuks", () => {
    const parsed = parseAhRaw("Alles van AH 2 voor 2.00 AH Gele uien 3 stuks 0 . 95 Voeg toe");
    const result = compareToSnapshot({ id: "525847", naam: "AH Gele uien", price: 0.89 }, parsed);
    expect(updatablePrice(result)).toBeNull();
  });

  it("leest het productblok vanaf de laatste 'Alles van' vóór de prijs", () => {
    const parsed = parseAhRaw("Menu Alles van de Bonus Bekijk Terug Alles van AH AH Tomaten 500 g 1 . 79 Voeg toe");
    expect(parsed?.name).toBe("AH Tomaten");
    expect(parsed?.price).toBe(1.79);
  });

  it.each([
    ["promotekst na de prijs", "Alles van AH AH Kipfilet 300 g Prijs per KG € 13,30 3 . 99 voor 3.99 Vandaag", "AH Kipfilet", 4.49],
    ["volumekorting in de naam", "Alles van AH AH Aubergine 2 voor 1.19 AH Aubergine per stuk 0 . 99", "AH Aubergine", 1.09],
  ])("neemt niets automatisch over bij %s (review FBB-73)", (_label, raw, naam, price) => {
    expect(updatablePrice(compareToSnapshot({ id: "1", naam, price }, parseAhRaw(raw)))).toBeNull();
  });
});

describe("pricecheck, Codex-review FBB-73", () => {
  const snap = (price: number) => ({ id: "4180", naam: "AH Aubergine", price });
  const nothingAutomatic = (raw: string, price = 1.09) => {
    const result = compareToSnapshot(snap(price), parseAhRaw(raw));
    expect(updatablePrice(result)).toBeNull();
    expect(isVerified(result)).toBe(false);
  };

  it("leest geen prijs uit navigatie vóór het productblok", () => {
    nothingAutomatic("Menu 0 . 99 per stuk AH Aubergine per stuk Alles van AH AH Aubergine per stuk Niet leverbaar");
  });

  it("verliest geen actietekst als er twee keer 'Alles van' in het blok staat", () => {
    nothingAutomatic("Alles van AH 25% korting op Alles van AH Aubergine per stuk 0 . 99 Voeg toe");
  });

  it("leest het blok na meerdere 'Alles van' wel, maar neemt niets automatisch over", () => {
    const raw = "Menu Alles van de Bonus Bekijk Terug Alles van AH AH Tomaten 500 g 1 . 79 Voeg toe";
    const result = compareToSnapshot({ id: "4088", naam: "AH Tomaten", price: 1.89 }, parseAhRaw(raw));
    expect(updatablePrice(result)).toBeNull();
  });

  it("eist bij een meer-stuks-actie een geslaagde eenheidsprijscontrole, ook bij stuks plus gewicht", () => {
    nothingAutomatic("Alles van AH 2 voor 1.19 AH Aubergine 2 stuks 300 g 0 . 99 Voeg toe");
  });

  it("ziet een actiebedrag met € niet aan voor de productprijs", () => {
    nothingAutomatic("Terug Alles van AH 2 voor € 1 . 19 per stuk AH Aubergine per stuk");
  });

  it("ziet een actiebedrag met € ook zonder 'Alles van' niet aan voor de productprijs", () => {
    nothingAutomatic("Terug 2 voor € 1 . 19 per stuk AH Aubergine per stuk");
  });

  it("neemt bij een meer-stuks-actie een wijziging wel over als de eenheidsprijs hem bevestigt", () => {
    const parsed = parseAhRaw("Alles van AH 2 voor 2.49 AH Spinazie kleinverpakking 200 g Normale prijs per KG € 8,45 Vandaag 1 . 69 Voeg toe");
    expect(updatablePrice(compareToSnapshot({ id: "1", naam: "AH Spinazie kleinverpakking", price: 1.59 }, parsed))).toBe(1.69);
  });

  it("applyCheck: stuks met meer-stuks-actie wijzigt geen prijs, bevestigt alleen een gelijke prijs", () => {
    const raw = "Alles van AH 2 voor 1.19 AH Aubergine per stuk 1 . 09 Voeg toe";
    const text = [
      '      { "id": "1", "naam": "AH Aubergine", "size": 1, "price": 1.05, "gezien": "2026-10-05" },',
      '      { "id": "2", "naam": "AH Aubergine", "size": 1, "price": 1.09, "gezien": "2026-10-05" },',
      "",
    ].join("\n");
    const results = [1.05, 1.09].map((price, i) =>
      compareToSnapshot({ id: String(i + 1), naam: "AH Aubergine", price }, parseAhRaw(raw)),
    );
    const { text: out, prices, seen } = applyCheck(text, results, "2026-11-19");
    expect(prices).toEqual({});
    expect(seen).toEqual(["2"]);
    expect(out).toContain('"id": "1", "naam": "AH Aubergine", "size": 1, "price": 1.05, "gezien": "2026-10-05"');
    expect(out).toContain('"id": "2", "naam": "AH Aubergine", "size": 1, "price": 1.09, "gezien": "2026-11-19"');
  });
});

describe("pricecheck, Codex-herreview FBB-73", () => {
  const nothingAutomatic = (raw: string, naam: string, price: number) => {
    const result = compareToSnapshot({ id: "1", naam, price }, parseAhRaw(raw));
    expect(updatablePrice(result)).toBeNull();
    expect(isVerified(result)).toBe(false);
  };

  it("oud formaat: geen prijs uit navigatie vóór 'Alles van'", () => {
    const parsed = parseAhRaw("Menu 0 . 99 per stuk AH Aubergine per stuk Alles van AH 1 . 19 per stuk AH Aubergine per stuk");
    expect(parsed?.price).toBe(1.19);
    // Een prijs vóór het productblok maakt het geheel onzeker: niets automatisch (final review FBB-73).
    expect(parsed?.onzeker).toBe(true);
    const result = compareToSnapshot({ id: "1", naam: "AH Aubergine", price: 1.79 }, parsed);
    expect(updatablePrice(result)).toBeNull();
    expect(isVerified(result)).toBe(false);
  });

  it("oud formaat: een tweede 'Alles van' vóór de prijs is onzeker", () => {
    nothingAutomatic("Alles van AH 25% korting op Alles van AH 0 . 99 1.09 per stuk AH Aubergine per stuk", "AH Aubergine", 1.19);
  });

  it("oud formaat: een tweede 'Alles van' zonder actietekst is ook onzeker", () => {
    nothingAutomatic("Alles van Menu Alles van AH 0 . 99 per stuk AH Aubergine per stuk", "AH Aubergine", 1.09);
  });

  it("meer-stuks: 'Prijs per KG' (zonder 'Normale') bevestigt de gewone prijs niet", () => {
    nothingAutomatic("Alles van AH 2 voor 2.50 AH Spinazie 200 g Prijs per KG € 6,25 1 . 25 Voeg toe", "AH Spinazie", 1.69);
  });

  it("meer-stuks: een eenheidsprijs per liter past niet bij grammen", () => {
    nothingAutomatic("Alles van AH 2 voor 2.50 AH Spinazie 200 g Normale prijs per LT € 6,25 1 . 25 Voeg toe", "AH Spinazie", 1.69);
  });

  it("meer-stuks in het oude formaat: een tweede bedrag wordt niet als gewone prijs overgenomen", () => {
    nothingAutomatic("Alles van AH 2 voor 2.49 1 . 25 2.49 200 g AH Spinazie 200 g", "AH Spinazie", 2.29);
  });

  it.each([
    "Alles van AH 2 voor: € 1 . 19 per stuk AH Aubergine per stuk",
    "Terug 2 voor - 1 . 19 per stuk AH Aubergine per stuk",
  ])("leest een actiebedrag met leestekens niet als prijs: %s", (raw) => {
    nothingAutomatic(raw, "AH Aubergine", 1.09);
  });

  it("leest het latere productblok als navigatie het eerste afbreekt, maar onzeker", () => {
    const parsed = parseAhRaw("Menu Alles van de Bonus Kies je winkel Alles van AH AH Aubergine per stuk 1 . 19 Voeg toe");
    expect(parsed?.name).toBe("AH Aubergine");
    expect(parsed?.price).toBe(1.19);
    expect(parsed?.onzeker).toBe(true);
  });
});

describe("pricecheck, Codex-review ronde 3 FBB-73 (regressies)", () => {
  it("houdt actietekst vóór 'Alles van' in het oude formaat zichtbaar", () => {
    const raw = "Bonus AH Avocado 2 voor € 1,99 Alles van AH 1 . 00 per stuk AH Avocado per stuk";
    const result = compareToSnapshot({ id: "169797", naam: "AH Avocado", price: 1.45 }, parseAhRaw(raw));
    expect(result.status).toBe("actie");
    expect(updatablePrice(result)).toBeNull();
  });

  it("maakt een eenheidsprijs met de verkeerde eenheid (per KG bij ml) onzeker", () => {
    const raw = "Alles van AH 2e halve prijs AH Kokosmelk 200 ml Normale prijs per KG € 8,45 Vandaag 1 . 27 Voeg toe";
    const result = compareToSnapshot({ id: "161932", naam: "AH Kokosmelk", price: 1.27 }, parseAhRaw(raw));
    expect(isVerified(result)).toBe(false);
  });
});

describe("pricecheck, FBB-94 volumeactie en bundeltotaal", () => {
  const avocado = (price: number) => ({ id: "169797", naam: "AH Avocado", price });

  it("bevestigt het bundeltotaal van een volumeactie niet als gewone prijs", () => {
    const raw = "Alles van AH 2 voor 1.99 1 . 00 1.99 per stuk AH Avocado per stuk";
    const same = compareToSnapshot(avocado(1.99), parseAhRaw(raw));
    expect(isVerified(same)).toBe(false);
    expect(updatablePrice(compareToSnapshot(avocado(1.85), parseAhRaw(raw)))).toBeNull();
  });

  it("herkent een volumeactie ook met leestekens ('2 voor: € 1,99')", () => {
    const raw = "Alles van AH Bonus 2 voor: € 1,99 1 . 00 1.99 per stuk AH Avocado per stuk";
    const parsed = parseAhRaw(raw);
    expect(parsed?.actie).toMatch(/2 voor/);
    const result = compareToSnapshot(avocado(1.85), parsed);
    expect(updatablePrice(result)).toBeNull();
    expect(isVerified(result)).toBe(false);
  });

  it("leest het oude formaat in een later blok na navigatie, maar onzeker", () => {
    const parsed = parseAhRaw("Alles van de Bonus Kies je winkel Alles van AH 1 . 09 per stuk AH Aubergine per stuk");
    expect(parsed?.price).toBe(1.09);
    expect(parsed?.name).toBe("AH Aubergine");
    expect(parsed?.onzeker).toBe(true);
    const result = compareToSnapshot({ id: "4180", naam: "AH Aubergine", price: 1.05 }, parsed);
    expect(updatablePrice(result)).toBeNull();
    expect(isVerified(result)).toBe(false);
  });

  it("neemt een 'gewone' prijs die gelijk is aan het actiebedrag niet over", () => {
    const raw = "Alles van AH voor 1.99 1 . 99 1.99 per stuk AH Avocado per stuk";
    expect(updatablePrice(compareToSnapshot(avocado(1.85), parseAhRaw(raw)))).toBeNull();
  });

  it("bevestigt bij een volumeactie met twee bedragen geen gewone prijs", () => {
    const raw = "Alles van AH 2 voor 1.99 1 . 00 1.20 per stuk AH Avocado per stuk";
    expect(isVerified(compareToSnapshot(avocado(1.2), parseAhRaw(raw)))).toBe(false);
  });

  it("herkent '2 voor: €' als volumeactie, zodat twee bedragen niet worden overgenomen", () => {
    const raw = "Alles van AH Bonus 2 voor: € 2,50 1 . 00 1.20 per stuk AH Avocado per stuk";
    expect(updatablePrice(compareToSnapshot(avocado(1.15), parseAhRaw(raw)))).toBeNull();
  });

  it("bevestigt bij een stuksproduct met één prijs en volumeactie nog steeds een gelijke prijs (FBB-73)", () => {
    const parsed = parseAhRaw("Alles van AH 2 voor 1.99 AH Avocado per stuk 1 . 45 Voeg toe");
    expect(isVerified(compareToSnapshot(avocado(1.45), parsed))).toBe(true);
  });
});

describe("pricecheck, Codex-review FBB-94: afwijkende schrijfwijzen van volumeacties", () => {
  const check = (raw: string, naam: string, price: number) => {
    const result = compareToSnapshot({ id: "1", naam, price }, parseAhRaw(raw));
    return [updatablePrice(result), isVerified(result)];
  };
  it.each([
    ["Alles van AH Bonus 2 voor 2 1 . 00 2.00 per stuk AH Avocado per stuk", "AH Avocado", 1.45],
    ["Alles van AH 2 voor: € 3,30 AH Griekse feta 200 g Normale prijs per KG € 8,45 Vandaag 1 . 65 Voeg toe", "AH Griekse feta", 1.75],
    ["Alles van AH Bonus 2 voor: € 2,90 1 . 45 per stuk AH Avocado per stuk", "AH Avocado", 1.45],
    ["Alles van AH 2 voor € 3,- 1 . 50 per stuk AH Avocado per stuk", "AH Avocado", 1.45],
  ])("niets automatisch bij %s", (raw, naam, price) => {
    expect(check(raw, naam, price)).toEqual([null, false]);
  });
});

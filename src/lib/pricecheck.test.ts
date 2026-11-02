import { describe, expect, it } from "vitest";
import {
  applyPriceUpdates,
  canBumpDate,
  compareToSnapshot,
  parseAhRaw,
  updatablePrice,
  setSnapshotDate,
  type CheckResult,
  type SnapshotProduct,
} from "./pricecheck";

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

describe("setSnapshotDate", () => {
  it("zet alleen de datum in _meta om", () => {
    const text = '{\n  "_meta": {\n    "datum": "2026-10-05",\n    "bron": "x"\n  },\n  "producten": {}\n}\n';
    expect(setSnapshotDate(text, "2026-11-01")).toBe(text.replace("2026-10-05", "2026-11-01"));
  });

  it("weigert een ongeldige datum of een bestand zonder datum", () => {
    expect(() => setSnapshotDate('{ "_meta": { "datum": "2026-10-05" } }', "1 november")).toThrow("datum");
    expect(() => setSnapshotDate("{}", "2026-11-01")).toThrow("datum");
  });
});

describe("canBumpDate", () => {
  const r = (status: CheckResult["status"]): CheckResult => ({ id: "1", status });

  const actie = (over: Partial<CheckResult>): CheckResult => ({ id: "1", status: "actie", oud: 1, nieuw: 1, betrouwbaar: true, ...over });

  it("mag als alles ok is, ook als er een prijs is bijgewerkt of een betrouwbare actie is gemeld", () => {
    expect(canBumpDate([r("ok"), r("prijs"), actie({})], 3)).toBe(true);
    expect(canBumpDate([actie({ nieuw: 1.1 })], 1)).toBe(true);
  });

  it("mag niet als een actie de gewone prijs niet zeker laat zien en de prijs afwijkt", () => {
    expect(canBumpDate([actie({ betrouwbaar: false, nieuw: 0.79, oud: 1.05 })], 1)).toBe(false);
  });

  it("mag niet als een actie met een te grote prijssprong niet automatisch wordt overgenomen", () => {
    expect(canBumpDate([actie({ nieuw: 3, oud: 1 })], 1)).toBe(false);
  });

  it("mag wel als een onzekere actie de snapshotprijs bevestigt", () => {
    expect(canBumpDate([actie({ betrouwbaar: false, nieuw: 1, oud: 1 })], 1)).toBe(true);
  });

  it("mag niet als een pagina onleesbaar was, een prijs verdacht is of een naam afwijkt", () => {
    expect(canBumpDate([r("ok"), r("leeg")], 2)).toBe(false);
    expect(canBumpDate([r("ok"), r("controle")], 2)).toBe(false);
    expect(canBumpDate([r("ok"), r("naam")], 2)).toBe(false);
  });

  it("mag niet als er producten ontbreken in de uitlezing", () => {
    expect(canBumpDate([r("ok")], 2)).toBe(false);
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

  it("neemt bij een 2-voor-actie de prijs voor één stuk over, want die verandert niet door de actie", () => {
    expect(run(1.05, "Terug Alles van AH 2 voor 1.19 0 . 99 per stuk AH Aubergine per stuk Vanaf maandag")).toBe(0.99);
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

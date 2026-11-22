import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  buildCheckOrder,
  catalogFromProducten,
  matchCheckjebon,
  parsePackage,
  type CatalogProduct,
  type CheckjebonRecord,
} from "./checkjebon";

/** Records in de vorm van de gepubliceerde export (supermarkt/checkjebon, data/supermarkets.json, winkel "ah"). */
const cjb = (id: string, p: number, s: string, n = `Product ${id}`): CheckjebonRecord => ({
  n,
  l: `wi${id}/product-${id}`,
  p,
  s,
});
const prod = (over: Partial<CatalogProduct> & { id: string }): CatalogProduct => ({
  naam: `AH Product ${over.id}`,
  size: 500,
  price: 1,
  gezien: "2026-11-15",
  ingredienten: ["x"],
  eenheid: "g",
  ...over,
});

describe("parsePackage", () => {
  it.each([
    ["500 g", { amount: 500, unit: "g" }],
    ["1 kg", { amount: 1000, unit: "g" }],
    ["0,75 l", { amount: 750, unit: "ml" }],
    ["250 ml", { amount: 250, unit: "ml" }],
    ["75 cl", { amount: 750, unit: "ml" }],
    ["per stuk", { amount: 1, unit: "stuk" }],
    ["4 stuks", { amount: 4, unit: "stuk" }],
  ])("leest %s", (text, expected) => {
    expect(parsePackage(text)).toEqual(expected);
  });

  it.each(["ca. 500 g", "4 x 1,5 l", "2 x 75 g", "350-450 g", "1EA", ""])("geeft null bij een onzekere inhoud: %s", (text) => {
    expect(parsePackage(text)).toBeNull();
  });
});

describe("matchCheckjebon", () => {
  it("koppelt op AH-id uit de link en noemt een gelijke verpakking exact", () => {
    const [m] = matchCheckjebon([prod({ id: "159760", size: 500 })], [cjb("159760", 0.99, "500 g")]);
    expect(m.status).toBe("exact");
    expect(m.signaalPrijs).toBe(0.99);
  });

  it("gebruikt de inhoud in onze productnaam als die er staat", () => {
    const [m] = matchCheckjebon([prod({ id: "4004", naam: "AH Rundergehakt 300 g", size: 300 })], [cjb("4004", 4.29, "300 g")]);
    expect(m.status).toBe("exact");
  });

  it("noemt een stuksproduct met size 1 exact bij 'per stuk'", () => {
    const [m] = matchCheckjebon([prod({ id: "4180", naam: "AH Aubergine", size: 1, eenheid: "stuk" })], [cjb("4180", 0.59, "per stuk")]);
    expect(m.status).toBe("exact");
  });

  it("noemt een rekeneenheid die niet de verpakking is onzeker (knoflook: 2 stuks = 20 tenen)", () => {
    const [m] = matchCheckjebon([prod({ id: "4160", naam: "AH Knoflook", size: 20, eenheid: "teen" })], [cjb("4160", 1.19, "2 stuks")]);
    expect(m.status).toBe("verpakking-onzeker");
  });

  it("noemt ons ca.-product onzeker, ook als het gewicht gelijk lijkt", () => {
    const [m] = matchCheckjebon([prod({ id: "51335", naam: "AH Zalmfilet ca. 310 g", size: 310 })], [cjb("51335", 6.99, "310 g")]);
    expect(m.status).toBe("verpakking-onzeker");
  });

  it("noemt een andere verpakking onzeker", () => {
    const [m] = matchCheckjebon([prod({ id: "1", size: 500 })], [cjb("1", 1.2, "400 g")]);
    expect(m.status).toBe("verpakking-onzeker");
  });

  it("noemt een ca.-gewicht of multipack onzeker", () => {
    const out = matchCheckjebon(
      [prod({ id: "1", size: 500 }), prod({ id: "2", size: 1500 })],
      [cjb("1", 8.95, "ca. 500 g"), cjb("2", 6.98, "4 x 1,5 l")],
    );
    expect(out.map((m) => m.status)).toEqual(["verpakking-onzeker", "verpakking-onzeker"]);
  });

  it("meldt ontbrekende en dubbele ids apart", () => {
    const out = matchCheckjebon(
      [prod({ id: "1" }), prod({ id: "2" })],
      [cjb("2", 1, "500 g"), cjb("2", 1.1, "500 g")],
    );
    expect(out.find((m) => m.id === "1")?.status).toBe("ontbreekt");
    expect(out.find((m) => m.id === "2")?.status).toBe("dubbel");
  });

  it("negeert records zonder AH-id in de link", () => {
    const [m] = matchCheckjebon([prod({ id: "1" })], [{ n: "x", l: "something/else", p: 1, s: "500 g" }]);
    expect(m.status).toBe("ontbreekt");
  });

  it("berekent de afwijking alleen bij een exacte match", () => {
    const out = matchCheckjebon(
      [prod({ id: "1", price: 1.0 }), prod({ id: "2", price: 1.0 })],
      [cjb("1", 1.1, "500 g"), cjb("2", 1.1, "400 g")],
    );
    expect(out[0].afwijking).toBeCloseTo(0.1);
    expect(out[1].afwijking).toBeUndefined();
  });

  it("verandert de catalogus niet", () => {
    const catalog = [prod({ id: "1", price: 1 })];
    const frozen = JSON.parse(JSON.stringify(catalog));
    matchCheckjebon(catalog, [cjb("1", 2, "500 g")]);
    expect(catalog).toEqual(frozen);
  });
});

describe("buildCheckOrder", () => {
  it("zet eerst exacte afwijkingen (grootste eerst), dan onzeker/ontbrekend/dubbel, en exact gelijk als laatste", () => {
    const catalog = [
      prod({ id: "11", price: 1, gezien: "2026-10-01" }),
      prod({ id: "12", price: 1, gezien: "2026-11-15" }),
      prod({ id: "13", price: 1, gezien: "2026-11-15" }),
      prod({ id: "14", price: 1, gezien: "2026-11-10" }),
      prod({ id: "15", price: 1, gezien: "2026-10-05" }),
    ];
    const records = [
      cjb("11", 1, "500 g"),
      cjb("12", 1.05, "500 g"),
      cjb("13", 1.5, "500 g"),
      cjb("14", 1, "400 g"),
    ];
    const order = buildCheckOrder(matchCheckjebon(catalog, records));
    expect(order.map((r) => r.id)).toEqual(["13", "12", "15", "14", "11"]);
    expect(order.map((r) => r.reden)).toEqual([
      "prijsafwijking",
      "prijsafwijking",
      "ontbreekt in Checkjebon",
      "verpakking onzeker",
      "geen afwijking",
    ]);
  });

  it("laat geen product stilletjes weg", () => {
    const catalog = [prod({ id: "1" }), prod({ id: "2" }), prod({ id: "3" })];
    const order = buildCheckOrder(matchCheckjebon(catalog, [cjb("1", 1, "500 g")]));
    expect(order.map((r) => r.id).sort()).toEqual(["1", "2", "3"]);
  });

  it("telt een afwijking onder een cent niet als afwijking", () => {
    const order = buildCheckOrder(matchCheckjebon([prod({ id: "1", price: 1 })], [cjb("1", 1.004, "500 g")]));
    expect(order[0].reden).toBe("geen afwijking");
  });
});

describe("checkjebon schrijft nooit", () => {
  it("het script en de module importeren geen schrijffuncties", () => {
    for (const file of ["scripts/checkjebon.ts", "src/lib/checkjebon.ts"]) {
      expect(readFileSync(file, "utf8")).not.toMatch(/writeFile|appendFile|createWriteStream|applyPriceUpdates|applySeenDates/);
    }
  });
});

describe("Codex-review FBB-113", () => {
  it("gebruikt de eenheid van het ingrediënt: 1 stuk is niet 1 g, 250 ml is niet 250 g", () => {
    const out = matchCheckjebon(
      [prod({ id: "4180", naam: "AH Aubergine", size: 1, eenheid: "stuk" }), prod({ id: "63360", naam: "AH Olijfolie mild", size: 250, eenheid: "ml" })],
      [cjb("4180", 0.59, "1 g"), cjb("63360", 2.99, "250 g")],
    );
    expect(out.map((m) => m.status)).toEqual(["verpakking-onzeker", "verpakking-onzeker"]);
  });

  it("noemt een product zonder eenduidige eenheid (blik, zakje, onbekend) onzeker", () => {
    const out = matchCheckjebon(
      [prod({ id: "1", naam: "AH Kidneybonen", size: 1, eenheid: "blik" }), prod({ id: "2", naam: "AH X", size: 500, eenheid: undefined })],
      [cjb("1", 0.69, "1 stuk"), cjb("2", 1, "500 g")],
    );
    expect(out.map((m) => m.status)).toEqual(["verpakking-onzeker", "verpakking-onzeker"]);
  });

  it.each(["AH Griekse feta 2-pack 2 x 75 g", "AH Feta 2x75g", "AH Yoghurt 450-550 g"])("ziet een multipack of bereik in onze naam als onzeker: %s", (naam) => {
    const [m] = matchCheckjebon([prod({ id: "462468", naam, size: 150 })], [cjb("462468", 2.25, "75 g")]);
    expect(m.status).toBe("verpakking-onzeker");
  });

  it("rondt bij omrekenen niet af: 0,3004 kg is geen 300 g", () => {
    const [m] = matchCheckjebon([prod({ id: "1", size: 300 })], [cjb("1", 1, "0,3004 kg")]);
    expect(m.status).toBe("verpakking-onzeker");
    expect(parsePackage("0,3004 kg")?.amount).toBeCloseTo(300.4);
  });

  it("sorteert afwijkingen op het verschil in euro, niet in procent", () => {
    const order = buildCheckOrder(
      matchCheckjebon(
        [prod({ id: "1", price: 1.0 }), prod({ id: "2", price: 9.0 }), prod({ id: "3", price: 2.0 })],
        [cjb("1", 2.4, "500 g"), cjb("2", 11.46, "500 g"), cjb("3", 2.01, "500 g")],
      ),
    );
    expect(order.map((r) => r.id)).toEqual(["2", "1", "3"]);
    expect(order[2].reden).toBe("prijsafwijking");
  });

  it("catalogFromProducten neemt de eenheid uit ingredienten.json en wist hem bij tegenstrijdige eenheden", () => {
    const cat = catalogFromProducten(
      { producten: { a: [{ id: "1", naam: "X", size: 1, price: 1 }], b: [{ id: "1", naam: "X", size: 1, price: 1 }], c: [{ id: "2", naam: "Y", size: 1, price: 1 }] } },
      { a: { eenheid: "g" }, b: { eenheid: "ml" }, c: { eenheid: "stuk" } },
    );
    expect(cat.find((p) => p.id === "1")?.eenheid).toBeUndefined();
    expect(cat.find((p) => p.id === "2")?.eenheid).toBe("stuk");
  });
});

describe("Codex-herreview FBB-113", () => {
  it("controleert de ingrediënteenheid vóór de naam: knoflook (teen) met '2 stuks' in de naam is onzeker", () => {
    const [m] = matchCheckjebon([prod({ id: "4160", naam: "AH Knoflook (2 stuks)", size: 20, eenheid: "teen" })], [cjb("4160", 1.19, "2 stuks")]);
    expect(m.status).toBe("verpakking-onzeker");
  });

  it("noemt een naam in g bij een ingrediënt in ml onzeker", () => {
    const [m] = matchCheckjebon([prod({ id: "1", naam: "AH Kookroom 500 g", size: 500, eenheid: "ml" })], [cjb("1", 1, "500 g")]);
    expect(m.status).toBe("verpakking-onzeker");
  });

  it.each(["AH Feta 2-pack 75 g", "AH Feta multipack 75 g", "AH Yoghurt 450 tot 550 g"])("ziet %s als onzeker", (naam) => {
    const [m] = matchCheckjebon([prod({ id: "1", naam, size: 75 })], [cjb("1", 1, "75 g")]);
    expect(m.status).toBe("verpakking-onzeker");
  });
});

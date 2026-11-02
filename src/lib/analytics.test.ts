import { describe, expect, it } from "vitest";
import { buildReport, type AppEvent, type EventType } from "./analytics";

let n = 0;
const ev = (type: EventType, customerId: string, menuId: string | undefined, over: Partial<AppEvent> = {}): AppEvent => ({
  id: `e${n++}`,
  customerId,
  ...(menuId !== undefined && { menuId }),
  type,
  at: `2026-10-09T10:00:${String(n % 60).padStart(2, "0")}.000Z`,
  ...over,
});

describe("buildReport", () => {
  it("telt per stap het aantal verschillende menu's, niet het aantal gebeurtenissen", () => {
    const report = buildReport([
      ev("menu_aangemaakt", "c1", "m1"),
      ev("menu_aangemaakt", "c2", "m2"),
      ev("menu_aangemaakt", "c3", "m3"),
      ev("pagina_geopend", "c1", "m1"),
      ev("pagina_geopend", "c1", "m1"),
      ev("pagina_geopend", "c2", "m2"),
      ev("bevestigd", "c1", "m1"),
    ]);

    expect(report.menus).toBe(3);
    expect(report.steps.pagina_geopend).toBe(2);
    expect(report.steps.bevestigd).toBe(1);
    expect(report.steps.optie_gekozen).toBe(0);
  });

  it("geeft een lege rapportage zonder gebeurtenissen", () => {
    const report = buildReport([]);

    expect(report.menus).toBe(0);
    expect(Object.values(report.steps).every((v) => v === 0)).toBe(true);
    expect(report.willingness).toEqual({});
  });

  it("telt voor betalingsbereidheid per klant alleen het laatste antwoord", () => {
    const report = buildReport([
      ev("wtp_antwoord", "c1", "m1", { detail: "nee", at: "2026-10-09T10:00:00.000Z" }),
      ev("wtp_antwoord", "c1", "m2", { detail: "5", at: "2026-10-16T10:00:00.000Z" }),
      ev("wtp_antwoord", "c2", "m1", { detail: "nee", at: "2026-10-09T11:00:00.000Z" }),
    ]);

    expect(report.willingness).toEqual({ "5": 1, nee: 1 });
  });

  it("negeert een antwoord zonder detail bij de betalingsbereidheid, maar telt de stap wel", () => {
    const report = buildReport([ev("wtp_antwoord", "c1", "m1")]);

    expect(report.willingness).toEqual({});
    expect(report.steps.wtp_antwoord).toBe(1);
  });

  describe("prijsnauwkeurigheid", () => {
    it("is leeg zonder antwoorden", () => {
      expect(buildReport([]).priceAccuracy).toEqual({ answers: {}, withAmount: 0, avgDeviationPct: null, avgAbsDeviationPct: null });
    });

    it("telt per menu het laatste antwoord", () => {
      const report = buildReport([
        ev("prijs_antwoord", "c1", "m1", { detail: "klopt||20", at: "2026-10-10T10:00:00.000Z" }),
        ev("prijs_antwoord", "c1", "m1", { detail: "veel-anders|30|20", at: "2026-10-10T11:00:00.000Z" }),
        ev("prijs_antwoord", "c2", "m2", { detail: "klopt||15", at: "2026-10-10T12:00:00.000Z" }),
      ]);

      expect(report.priceAccuracy.answers).toEqual({ "veel-anders": 1, klopt: 1 });
    });

    it("rekent de afwijking uit tussen het genoemde en het echte bedrag", () => {
      const report = buildReport([
        ev("prijs_antwoord", "c1", "m1", { detail: "iets-anders|22|20" }),
        ev("prijs_antwoord", "c2", "m2", { detail: "iets-anders|9|10" }),
        ev("prijs_antwoord", "c3", "m3", { detail: "klopt||12" }),
      ]);

      expect(report.priceAccuracy.withAmount).toBe(2);
      expect(report.priceAccuracy.avgDeviationPct).toBeCloseTo(0);
      expect(report.priceAccuracy.avgAbsDeviationPct).toBeCloseTo(10);
    });

    it("slaat een antwoord met een kapotte detail over in plaats van te breken", () => {
      const report = buildReport([ev("prijs_antwoord", "c1", "m1", { detail: "rommel" })]);

      expect(report.priceAccuracy.withAmount).toBe(0);
      expect(report.priceAccuracy.avgAbsDeviationPct).toBeNull();
    });
  });
});

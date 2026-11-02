import { describe, expect, it } from "vitest";
import { formatCuisines, formatDateNl, formatEuro } from "./format";

describe("formatEuro", () => {
  it("schrijft bedragen op zijn Nederlands met een komma en twee decimalen", () => {
    expect(formatEuro(21.35)).toBe("€ 21,35");
    expect(formatEuro(4)).toBe("€ 4,00");
    expect(formatEuro(0)).toBe("€ 0,00");
  });

  it("zet de duizendtallen goed", () => {
    expect(formatEuro(1234.5)).toBe("€ 1.234,50");
  });

  it("rondt af op centen", () => {
    expect(formatEuro(2.676)).toBe("€ 2,68");
    expect(formatEuro(2.674)).toBe("€ 2,67");
  });
});

describe("formatDateNl", () => {
  it("schrijft een ISO-datum als dag en maand in het Nederlands", () => {
    expect(formatDateNl("2026-10-15")).toBe("15 oktober");
    expect(formatDateNl("2026-03-01")).toBe("1 maart");
  });

  it("weigert een ongeldige datum", () => {
    expect(() => formatDateNl("15-10-2026")).toThrow("datum");
  });
});

describe("formatCuisines", () => {
  it("zet elke keuken met een hoofdletter en laat 'en' staan", () => {
    expect(formatCuisines("italiaans")).toBe("Italiaans");
    expect(formatCuisines("grieks en mexicaans")).toBe("Grieks en Mexicaans");
  });

  it("laat een lege tekst met rust", () => {
    expect(formatCuisines("")).toBe("");
  });
});

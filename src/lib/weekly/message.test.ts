import { describe, expect, it } from "vitest";
import { buildWeeklyMessage, type MessageInput } from "./message";

const base: MessageInput = {
  voornaam: "Piet",
  keuken: "italiaans",
  recipeNames: ["Pasta alla Norma", "Tomaat-mozzarellapasta", "Spaghetti arrabbiata"],
  cost: 16.65,
  savings: { perPortion: 4.81, basketPerPortion: 2.77, percentage: 63 },
  link: "https://weekmenu.example/menu/abc",
  validUntil: "2026-10-15",
  priceDate: "2026-10-05",
};

describe("buildWeeklyMessage", () => {
  it("groet de klant en noemt de keuken met een hoofdletter", () => {
    const message = buildWeeklyMessage(base);

    expect(message.startsWith("Hoi Piet!")).toBe(true);
    expect(message).toContain("Italiaans");
  });

  it("zet bij twee keukens beide met een hoofdletter", () => {
    expect(buildWeeklyMessage({ ...base, keuken: "mexicaans en nederlands" })).toContain("Mexicaans en Nederlands");
  });

  it("zet de drie recepten genummerd onder elkaar", () => {
    const message = buildWeeklyMessage(base);

    expect(message).toContain("1. Pasta alla Norma\n2. Tomaat-mozzarellapasta\n3. Spaghetti arrabbiata");
  });

  it("noemt de kosten en de besparing met de HelloFresh-referentie, de prijsdatum en dat bezorging niet is meegerekend", () => {
    const message = buildWeeklyMessage(base);

    expect(message).toContain("€ 16,65");
    expect(message).toContain("€ 2,77 per portie");
    expect(message).toContain("63%");
    expect(message).toContain("HelloFresh (€ 7,58 per portie)");
    expect(message).toContain("5 oktober");
    expect(message).toContain("zonder bezorging");
  });

  it("laat HelloFresh weg als er geen besparing te tonen is", () => {
    const message = buildWeeklyMessage({ ...base, savings: null });

    expect(message).not.toContain("HelloFresh");
    expect(message).toContain("€ 16,65");
  });

  it("laat HelloFresh weg als het mandje niet goedkoper is", () => {
    const message = buildWeeklyMessage({ ...base, savings: { perPortion: -1, basketPerPortion: 8.58, percentage: -13 } });

    expect(message).not.toContain("HelloFresh");
  });

  it("sluit af met de link en de laatste geldige dag", () => {
    const message = buildWeeklyMessage(base);

    expect(message).toContain("https://weekmenu.example/menu/abc");
    expect(message).toContain("t/m 15 oktober");
    expect(message.trimEnd()).toBe(message);
    expect(message).not.toMatch(/\n{3,}/);
  });

  it("zegt niet dat je met één tik je mandje vult als er niets te kopen is", () => {
    const message = buildWeeklyMessage({ ...base, nothingToBuy: true });

    expect(message).not.toContain("mandje met één tik");
    expect(message).toContain("al in huis");
    expect(message).toContain(base.link);
  });
});

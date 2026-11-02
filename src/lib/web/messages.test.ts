import { describe, expect, it } from "vitest";
import { codeForReason, noticeText } from "./messages";

describe("codeForReason", () => {
  it("zet de redenen uit de service om naar vaste codes", () => {
    expect(codeForReason("al bevestigd")).toBe("al-bevestigd");
    expect(codeForReason("prijzen verouderd")).toBe("prijzen-verouderd");
    expect(codeForReason("producten niet meer beschikbaar")).toBe("producten");
    expect(codeForReason("recept niet meer beschikbaar")).toBe("recept");
    expect(codeForReason("optie bestaat niet")).toBe("optie");
    expect(codeForReason("verlopen")).toBe("verlopen");
    expect(codeForReason("ongeldig")).toBe("ongeldig");
    expect(codeForReason("vervangen")).toBe("vervangen");
  });

  it("geeft voor een onbekende reden een algemene code, nooit de reden zelf", () => {
    expect(codeForReason("<script>alert(1)</script>")).toBe("fout");
  });
});

describe("meldingen bij de vraag of het bedrag klopte", () => {
  it("heeft vaste codes en teksten voor een te vroeg antwoord en een ongeldig bedrag", () => {
    expect(codeForReason("nog niet bevestigd")).toBe("prijs-eerst");
    expect(codeForReason("ongeldig bedrag")).toBe("bedrag");
    expect(noticeText("prijs-eerst")).toEqual({ tone: "fout", text: expect.stringContaining("AH") });
    expect(noticeText("bedrag")).toEqual({ tone: "fout", text: expect.stringContaining("bedrag") });
  });

  it("bedankt voor het prijsantwoord", () => {
    expect(noticeText("prijs-bedankt")).toEqual({ tone: "ok", text: expect.stringContaining("Bedankt") });
  });
});

describe("noticeText", () => {
  it("geeft een vriendelijke tekst per code, met een toon", () => {
    expect(noticeText("opgeslagen")).toEqual({ tone: "ok", text: expect.stringContaining("opgeslagen") });
    expect(noticeText("herprijsd")?.text).toContain("prijzen");
    expect(noticeText("al-bevestigd")).toEqual({ tone: "fout", text: expect.stringContaining("AH") });
  });

  it("meldt dat er niets te kopen is als alles al in huis is", () => {
    expect(noticeText("klaar")).toEqual({ tone: "ok", text: expect.stringContaining("in huis") });
  });

  it("bedankt voor het antwoord op de peiling en weigert een ongeldig antwoord", () => {
    expect(noticeText("bedankt")).toEqual({ tone: "ok", text: expect.stringContaining("Bedankt") });
    expect(codeForReason("ongeldig antwoord")).toBe("antwoord");
    expect(noticeText("antwoord")?.tone).toBe("fout");
  });

  it("heeft meldingen voor het wisselen van een recept", () => {
    expect(noticeText("gewisseld")).toEqual({ tone: "ok", text: expect.stringContaining("vervangen") });
    expect(codeForReason("recept zit niet in het menu")).toBe("wissel");
    expect(codeForReason("recept zit al in het menu")).toBe("wissel");
    expect(noticeText("wissel")?.tone).toBe("fout");
  });

  it("heeft meldingen voor de keuze van keukens", () => {
    expect(noticeText("keuken")).toEqual({ tone: "ok", text: expect.stringContaining("keuze") });
    expect(codeForReason("geen menu mogelijk met die keuze")).toBe("keuze-onmogelijk");
    expect(noticeText("keuze-onmogelijk")?.tone).toBe("fout");
    for (const reason of ["onbekende keuken", "kies hoogstens 2 keukens", "kies twee verschillende keukens"]) {
      expect(codeForReason(reason)).toBe("keuze-ongeldig");
    }
    expect(noticeText("keuze-ongeldig")?.tone).toBe("fout");
  });

  it("negeert een onbekende of ontbrekende code, zodat er nooit vrije tekst uit de URL op de pagina komt", () => {
    expect(noticeText(undefined)).toBeNull();
    expect(noticeText("<b>hoi</b>")).toBeNull();
  });
});

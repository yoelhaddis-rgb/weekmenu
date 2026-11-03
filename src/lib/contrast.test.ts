import { describe, expect, it } from "vitest";
import { contrastRatio, relativeLuminance } from "./contrast";

describe("contrastRatio", () => {
  it("is 21 voor zwart op wit en 1 voor dezelfde kleur", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrastRatio("#c4512f", "#c4512f")).toBeCloseTo(1, 5);
  });

  it("is symmetrisch", () => {
    expect(contrastRatio("#2e2a1e", "#fbf5ea")).toBeCloseTo(contrastRatio("#fbf5ea", "#2e2a1e"), 10);
  });

  it("klopt met een bekend voorbeeld: #767676 op wit is ongeveer 4,54", () => {
    expect(contrastRatio("#767676", "#ffffff")).toBeCloseTo(4.54, 1);
  });

  it("neemt hoofd- en kleine letters en korte hex niet stilzwijgend aan", () => {
    expect(relativeLuminance("#FFFFFF")).toBeCloseTo(1, 5);
    expect(() => relativeLuminance("fff")).toThrow();
    expect(() => relativeLuminance("#12345")).toThrow();
    expect(() => relativeLuminance("rood")).toThrow();
  });
});

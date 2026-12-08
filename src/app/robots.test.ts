import { describe, expect, it } from "vitest";
import robots from "./robots";

// FBB-140: een crawler liep alle demo-receptpagina's af en at de gratis Vercel-limiet op.
// Elke /demo-pagina draait op de server; crawlers horen daar niet te komen.
describe("robots.txt", () => {
  const rules = [robots().rules].flat();
  const all = rules.find((r) => [r.userAgent].flat().includes("*"))!;
  const disallow = [all.disallow ?? []].flat();

  it("weert alle crawlers van de demo, de API en persoonlijke menu's", () => {
    expect(disallow).toEqual(["/demo", "/api", "/menu"]);
  });

  it("laat de homepage open, zodat linkvoorbeelden (LinkedIn) blijven werken", () => {
    expect([all.allow].flat()).toContain("/");
    expect(disallow).not.toContain("/");
  });

  it("blokkeert het linkvoorbeeld-plaatje en de openbare pagina's niet", () => {
    for (const path of ["/opengraph-image", "/privacy", "/voorwaarden"]) {
      expect(disallow.some((rule) => path.startsWith(rule))).toBe(false);
    }
  });
});

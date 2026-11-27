import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: () => {}, push: () => {}, prefetch: () => {} }), usePathname: () => "/demo/kies", useSearchParams: () => new URLSearchParams() }));
import { DietFields } from "../diet-fields";
import { Picker } from "./picker";

const recepten = [
  { id: "a", naam: "Gerecht A", keuken: "grieks", vegetarisch: true, tijd: 20 },
  { id: "b", naam: "Gerecht B", keuken: "turks", vegetarisch: false, tijd: 30 },
];
const html = (picked: string[]) =>
  renderToStaticMarkup(<Picker diet="alles" avoid={[]} filterFields={null} recipes={recepten} initialPicked={picked} initialPersons={2} />);

describe("kiezen zonder JavaScript", () => {
  it("het plusje is een link die het gerecht aan de keuze toevoegt", () => {
    expect(html(["a"])).toContain('href="/demo/kies?r=a&amp;r=b"');
  });
  it("een gekozen gerecht heeft een link die het weer weghaalt", () => {
    expect(html(["a", "b"])).toContain('href="/demo/kies?r=b"');
  });
  it("het plusje is een gewone link, zonder knoprol", () => {
    expect(html([])).not.toMatch(/role="button"[^>]*href="\/demo\/kies/);
    expect(html([])).toContain('aria-label="Kies Gerecht A"');
  });
  it("het aantal personen hoort bij het filterformulier, zodat Pas toe het meeneemt", () => {
    expect(html([])).toMatch(/<form[^>]*id="kies-filters"/);
    expect(html([])).toMatch(/<select[^>]*form="kies-filters"[^>]*name="p"|<select[^>]*name="p"[^>]*form="kies-filters"/);
  });
  it("de melding zegt niet meer dat kiezen JavaScript nodig heeft", () => expect(html([])).not.toContain("Zet JavaScript aan om gerechten te kiezen"));
  it("'Wat is pescotarisch?' is groot genoeg om aan te tikken", () => expect(renderToStaticMarkup(<DietFields diet="alles" />)).toMatch(/<summary[^>]*min-h-11/));
});

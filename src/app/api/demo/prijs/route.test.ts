import { describe, expect, it } from "vitest";
import { loadRecipes } from "../../../../lib/data";
import { getGuard } from "../../../../lib/web/guard";
import { GET } from "./route";

const IDS = loadRecipes().map((r) => r.id);
const call = (query: string, ip = "203.0.113.7") =>
  GET(new Request(`http://localhost/api/demo/prijs${query}`, { headers: { "x-forwarded-for": ip } }));

describe("GET /api/demo/prijs", () => {
  it("geeft aantal, kosten en prijs per portie voor een geldige keuze", async () => {
    const response = await call(`?r=${IDS[0]}&r=${IDS[1]}`, "203.0.113.1");
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.count).toBe(2);
    expect(body.cost).toBeGreaterThan(0);
    expect(body.perPortion).toBeGreaterThan(0);
  });

  it("rekent met het aantal personen uit p en valt bij onzin terug op 2", async () => {
    const two = await (await call(`?r=${IDS[0]}&r=${IDS[1]}`, "203.0.113.8")).json();
    const four = await (await call(`?r=${IDS[0]}&r=${IDS[1]}&p=4`, "203.0.113.8")).json();
    const bad = await (await call(`?r=${IDS[0]}&r=${IDS[1]}&p=99`, "203.0.113.8")).json();
    expect(four.cost).toBeGreaterThan(two.cost);
    expect(bad.cost).toBe(two.cost);
  });

  it("geeft count 0 en geen prijs zonder keuze of met onbekende ids", async () => {
    for (const query of ["", "?r=bestaat-niet", "?r=__proto__"]) {
      const body = await (await call(query, "203.0.113.2")).json();
      expect(body, query).toEqual({ count: 0, cost: null, perPortion: null });
    }
  });

  it("telt maximaal zes gerechten mee", async () => {
    const body = await (await call(`?${IDS.slice(0, 10).map((id) => `r=${id}`).join("&")}`, "203.0.113.3")).json();
    expect(body.count).toBe(6);
  });

  it("zet het antwoord niet in een cache", async () => {
    const response = await call(`?r=${IDS[0]}`, "203.0.113.4");
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  // Elke test gebruikt een eigen IP; de limiter staat op globalThis. Dat blijft veilig zolang vitest testbestanden isoleert.
  it("laat 120 aanvragen per minuut toe en weigert daarna met 429 en een geheel Retry-After", async () => {
    const ip = "198.51.100.99";
    for (let i = 0; i < 120; i++) expect((await call(`?r=${IDS[0]}`, ip)).status, `aanvraag ${i + 1}`).toBe(200);
    const blocked = await call(`?r=${IDS[0]}`, ip);
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("retry-after")).toMatch(/^\d+$/);
  });

  it("gebruikt een eigen budget: de prijsaanvragen houden paginabezoeken niet tegen", async () => {
    const ip = "198.51.100.77";
    for (let i = 0; i < 125; i++) await call(`?r=${IDS[0]}`, ip);
    expect(getGuard().admit(ip).allowed).toBe(true);
  });
});

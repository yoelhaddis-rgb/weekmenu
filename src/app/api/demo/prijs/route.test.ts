import { describe, expect, it } from "vitest";
import { loadRecipes } from "../../../../lib/data";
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

  it("weigert met 429 als een adres te vaak vraagt", async () => {
    const ip = "198.51.100.99";
    let last = 200;
    for (let i = 0; i < 80; i++) last = (await call(`?r=${IDS[0]}`, ip)).status;
    expect(last).toBe(429);
    expect((await call(`?r=${IDS[0]}`, ip)).headers.get("retry-after")).not.toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import { globalHeaders, menuRouteHeaders } from "./security";

const asMap = (headers: { key: string; value: string }[]) => Object.fromEntries(headers.map((h) => [h.key, h.value]));

describe("menuRouteHeaders", () => {
  it("lekt het token niet via de referrer en laat de pagina niet cachen of indexeren", () => {
    const headers = asMap(menuRouteHeaders());

    expect(headers["Referrer-Policy"]).toBe("no-referrer");
    expect(headers["Cache-Control"]).toBe("no-store, max-age=0");
    expect(headers["X-Robots-Tag"]).toBe("noindex, nofollow");
  });
});

describe("globalHeaders", () => {
  it("voorkomt inbedden in een andere site en het raden van bestandstypen", () => {
    const headers = asMap(globalHeaders());

    expect(headers["X-Frame-Options"]).toBe("DENY");
    expect(headers["X-Content-Type-Options"]).toBe("nosniff");
  });
});

import { describe, expect, it } from "vitest";
import { clientKeyFrom } from "./client";

const headers = (values: Record<string, string>) => ({
  get: (name: string) => values[name.toLowerCase()] ?? null,
});

describe("clientKeyFrom", () => {
  it("neemt het eerste adres uit x-forwarded-for", () => {
    expect(clientKeyFrom(headers({ "x-forwarded-for": "203.0.113.7, 10.0.0.1" }))).toBe("203.0.113.7");
  });

  it("valt terug op x-real-ip", () => {
    expect(clientKeyFrom(headers({ "x-real-ip": "198.51.100.2" }))).toBe("198.51.100.2");
  });

  it("gebruikt 'onbekend' als er geen adres is, zodat alle onbekende aanvragen één limiet delen", () => {
    expect(clientKeyFrom(headers({}))).toBe("onbekend");
  });

  it("kapt een absurd lange of lege waarde af", () => {
    expect(clientKeyFrom(headers({ "x-forwarded-for": "   " }))).toBe("onbekend");
    expect(clientKeyFrom(headers({ "x-forwarded-for": "a".repeat(500) })).length).toBeLessThanOrEqual(64);
  });

  it("geeft IPv6-adressen uit hetzelfde /64-blok dezelfde sleutel", () => {
    const a = clientKeyFrom(headers({ "x-forwarded-for": "2001:db8:abcd:12:1::1" }));
    const b = clientKeyFrom(headers({ "x-forwarded-for": "2001:0DB8:abcd:0012:ffff:ffff:ffff:ffff" }));
    expect(a).toBe(b);
    expect(clientKeyFrom(headers({ "x-forwarded-for": "2001:db8:abcd:13::1" }))).not.toBe(a);
  });

  it("verwerkt een ingekorte IPv6 met :: en laat IPv4 ongemoeid", () => {
    expect(clientKeyFrom(headers({ "x-forwarded-for": "2001:db8::1" }))).toBe(
      clientKeyFrom(headers({ "x-forwarded-for": "2001:db8:0:0:5:6:7:8" })),
    );
    expect(clientKeyFrom(headers({ "x-forwarded-for": "::1" }))).toBe(clientKeyFrom(headers({ "x-forwarded-for": "0:0:0:0:9::2" })));
    expect(clientKeyFrom(headers({ "x-forwarded-for": "203.0.113.7" }))).toBe("203.0.113.7");
  });
});

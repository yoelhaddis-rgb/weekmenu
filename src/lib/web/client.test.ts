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
});

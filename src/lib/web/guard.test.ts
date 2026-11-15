import { describe, expect, it } from "vitest";
import { RateLimiter } from "../ratelimit";
import { UNKNOWN_CLIENT } from "./client";
import { FeedbackLimits, RequestGuard } from "./guard";

function setup(general = 3, failures = 2) {
  let t = 0;
  const now = () => t;
  const guard = new RequestGuard(new RateLimiter(general, 60_000, now), new RateLimiter(failures, 600_000, now));
  return { guard, advance: (ms: number) => (t += ms) };
}

describe("RequestGuard", () => {
  it("laat aanvragen door tot de algemene limiet en blokkeert daarna", () => {
    const { guard } = setup(3);
    for (let i = 0; i < 3; i++) expect(guard.admit("ip").allowed).toBe(true);
    expect(guard.admit("ip")).toEqual({ allowed: false, retryAfterSeconds: 60 });
  });

  it("telt elk adres apart", () => {
    const { guard } = setup(1);
    expect(guard.admit("a").allowed).toBe(true);
    expect(guard.admit("b").allowed).toBe(true);
  });

  it("blokkeert een adres na te veel ongeldige tokens, ook al is de algemene limiet niet bereikt", () => {
    const { guard } = setup(100, 2);
    guard.recordFailure("ip");
    expect(guard.admit("ip").allowed).toBe(true);
    guard.recordFailure("ip");
    expect(guard.admit("ip").allowed).toBe(false);
  });

  it("raakt een ander adres niet door mislukte pogingen van dit adres", () => {
    const { guard } = setup(100, 1);
    guard.recordFailure("ip");
    expect(guard.admit("andere").allowed).toBe(true);
  });

  it("geeft na het venster weer ruimte", () => {
    const { guard, advance } = setup(1);
    guard.admit("ip");
    expect(guard.admit("ip").allowed).toBe(false);
    advance(60_001);
    expect(guard.admit("ip").allowed).toBe(true);
  });

  it("meldt de langste wachttijd als beide limieten vol zijn", () => {
    const { guard } = setup(1, 1);
    guard.admit("ip");
    guard.recordFailure("ip");
    expect(guard.admit("ip").retryAfterSeconds).toBe(600);
  });

  it("blokkeert nooit op mislukte pogingen als het adres onbekend is, zodat niet alle klanten samen één limiet delen", () => {
    const { guard } = setup(100, 1);
    guard.recordFailure(UNKNOWN_CLIENT);
    guard.recordFailure(UNKNOWN_CLIENT);

    expect(guard.admit(UNKNOWN_CLIENT).allowed).toBe(true);
  });
});

describe("FeedbackLimits", () => {
  function limits(perClient = 2, global = 3) {
    let t = 0;
    const now = () => t;
    return {
      limits: new FeedbackLimits(new RateLimiter(perClient, 600_000, now), new RateLimiter(global, 3_600_000, now)),
      advance: (ms: number) => (t += ms),
    };
  }

  it("blokkeert één adres na de limiet, maar niet een ander", () => {
    const { limits: l } = limits();
    expect(l.admit("a")).toBe(true);
    expect(l.admit("a")).toBe(true);
    expect(l.admit("a")).toBe(false);
    expect(l.admit("b")).toBe(true);
  });

  it("heeft een globale limiet over alle bezoekers, ook met steeds een ander adres", () => {
    const { limits: l } = limits(5, 3);
    expect([l.admit("a"), l.admit("b"), l.admit("c"), l.admit("d")]).toEqual([true, true, true, false]);
  });

  it("telt een afgewezen aanvraag niet mee voor de globale limiet", () => {
    const { limits: l, advance } = limits(1, 2);
    expect(l.admit("a")).toBe(true);
    expect(l.admit("a")).toBe(false);
    expect(l.admit("b")).toBe(true);
    advance(600_001);
    expect(l.admit("c")).toBe(false);
  });

  it("past bij een onbekend adres alleen de globale limiet toe", () => {
    const { limits: l } = limits(1, 3);
    expect([l.admit(UNKNOWN_CLIENT), l.admit(UNKNOWN_CLIENT), l.admit(UNKNOWN_CLIENT), l.admit(UNKNOWN_CLIENT)]).toEqual([true, true, true, false]);
  });
});

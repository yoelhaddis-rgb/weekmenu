import { describe, expect, it } from "vitest";
import { RateLimiter } from "./ratelimit";

describe("RateLimiter", () => {
  const clock = () => {
    let t = 1_000_000;
    return { now: () => t, advance: (ms: number) => (t += ms) };
  };

  it("staat aanvragen toe tot de limiet en weigert de volgende", () => {
    const c = clock();
    const limiter = new RateLimiter(3, 60_000, c.now);

    expect([1, 2, 3].map(() => limiter.check("ip").allowed)).toEqual([true, true, true]);
    expect(limiter.check("ip").allowed).toBe(false);
  });

  it("geeft bij een weigering aan hoeveel seconden het duurt tot er weer ruimte is", () => {
    const c = clock();
    const limiter = new RateLimiter(1, 60_000, c.now);
    limiter.check("ip");
    c.advance(20_000);

    expect(limiter.check("ip")).toEqual({ allowed: false, retryAfterSeconds: 40 });
  });

  it("staat weer aanvragen toe nadat het venster is verstreken", () => {
    const c = clock();
    const limiter = new RateLimiter(1, 60_000, c.now);
    limiter.check("ip");
    c.advance(60_001);

    expect(limiter.check("ip")).toEqual({ allowed: true, retryAfterSeconds: 0 });
  });

  it("houdt verschillende sleutels los van elkaar", () => {
    const limiter = new RateLimiter(1, 60_000, clock().now);
    limiter.check("a");

    expect(limiter.check("b").allowed).toBe(true);
    expect(limiter.check("a").allowed).toBe(false);
  });

  it("telt geweigerde aanvragen niet mee, zodat het venster gewoon doorschuift", () => {
    const c = clock();
    const limiter = new RateLimiter(2, 60_000, c.now);
    limiter.check("ip");
    c.advance(30_000);
    limiter.check("ip");
    for (let i = 0; i < 10; i++) limiter.check("ip");
    c.advance(30_001);

    expect(limiter.check("ip").allowed).toBe(true);
  });

  it("ruimt verlopen sleutels op zodat het geheugen niet onbeperkt groeit", () => {
    const c = clock();
    const limiter = new RateLimiter(1, 1_000, c.now);
    for (let i = 0; i < 100; i++) limiter.check(`ip${i}`);
    c.advance(2_000);
    limiter.check("nieuw");

    expect(limiter.size).toBe(1);
  });

  it("kijkt met peek of er ruimte is zonder een aanvraag mee te tellen", () => {
    const limiter = new RateLimiter(1, 60_000, clock().now);

    expect(limiter.peek("ip").allowed).toBe(true);
    expect(limiter.peek("ip").allowed).toBe(true);
    limiter.check("ip");
    expect(limiter.peek("ip")).toEqual({ allowed: false, retryAfterSeconds: 60 });
  });

  it("houdt het aantal sleutels begrensd door de oudste te laten vallen", () => {
    const limiter = new RateLimiter(1, 60_000, clock().now, 2);
    limiter.check("a");
    limiter.check("b");
    limiter.check("c");

    expect(limiter.size).toBe(2);
    expect(limiter.check("a").allowed).toBe(true);
  });
});

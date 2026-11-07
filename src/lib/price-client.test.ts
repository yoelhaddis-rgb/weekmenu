import { describe, expect, it } from "vitest";
import { requestPrice } from "./price-client";

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });

function deps(responses: Response[]) {
  const calls: string[] = [];
  const sleeps: number[] = [];
  const queue = [...responses];
  return {
    calls,
    sleeps,
    fetch: (async (url: string) => {
      calls.push(url);
      const next = queue.shift();
      if (!next) throw new Error("geen antwoord meer");
      return next;
    }) as unknown as typeof fetch,
    sleep: async (ms: number) => void sleeps.push(ms),
  };
}

describe("requestPrice", () => {
  it("vraagt de prijs van de gekozen gerechten, met gecodeerde ids", async () => {
    const d = deps([json(200, { count: 2, cost: 15.48, perPortion: 2.58 })]);
    expect(await requestPrice(["a", "b c"], undefined, d)).toBe(15.48);
    expect(d.calls).toEqual(["/api/demo/prijs?r=a&r=b%20c"]);
  });

  it("geeft een ander aantal personen mee, en laat 2 personen weg", async () => {
    const four = deps([json(200, { cost: 30 })]);
    await requestPrice(["a"], undefined, four, 4);
    expect(four.calls).toEqual(["/api/demo/prijs?r=a&p=4"]);
    const two = deps([json(200, { cost: 15 })]);
    await requestPrice(["a"], undefined, two, 2);
    expect(two.calls).toEqual(["/api/demo/prijs?r=a"]);
  });

  it("geeft null als de server geen prijs kent", async () => {
    const d = deps([json(200, { count: 0, cost: null, perPortion: null })]);
    expect(await requestPrice(["a"], undefined, d)).toBeNull();
  });

  it("wacht bij 429 zoveel als Retry-After zegt en probeert één keer opnieuw", async () => {
    const d = deps([json(429, { error: "te veel" }, { "retry-after": "2" }), json(200, { count: 1, cost: 7.4, perPortion: 3.7 })]);
    expect(await requestPrice(["a"], undefined, d)).toBe(7.4);
    expect(d.sleeps).toEqual([2000]);
    expect(d.calls).toHaveLength(2);
  });

  it("wacht hoogstens 5 seconden en gebruikt 1 seconde als Retry-After ontbreekt", async () => {
    const long = deps([json(429, {}, { "retry-after": "90" }), json(200, { cost: 1 })]);
    await requestPrice(["a"], undefined, long);
    expect(long.sleeps).toEqual([5000]);
    const none = deps([json(429, {}), json(200, { cost: 1 })]);
    await requestPrice(["a"], undefined, none);
    expect(none.sleeps).toEqual([1000]);
  });

  it("geeft op na een tweede 429 en probeert niet eindeloos", async () => {
    const d = deps([json(429, {}, { "retry-after": "1" }), json(429, {}, { "retry-after": "1" })]);
    await expect(requestPrice(["a"], undefined, d)).rejects.toThrow();
    expect(d.calls).toHaveLength(2);
  });

  it("geeft een fout bij een andere foutstatus", async () => {
    await expect(requestPrice(["a"], undefined, deps([json(500, {})]))).rejects.toThrow();
  });

  it("probeert niet opnieuw als de aanvraag intussen is afgebroken", async () => {
    const controller = new AbortController();
    const d = deps([json(429, {}, { "retry-after": "1" }), json(200, { cost: 1 })]);
    const sleepThenAbort = async () => {
      controller.abort();
    };
    await expect(requestPrice(["a"], controller.signal, { ...d, sleep: sleepThenAbort })).rejects.toMatchObject({ name: "AbortError" });
    expect(d.calls).toHaveLength(1);
  });
});

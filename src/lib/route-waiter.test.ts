import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRouteWaiter, sheetCloseFocusTarget } from "./route-waiter";

describe("createRouteWaiter", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("lost op bij een routewissel, ruim vóór de time-out, en ruimt de timer op", async () => {
    const waiter = createRouteWaiter(1000);
    let done = false;
    const p = waiter.wait().then(() => (done = true));
    expect(waiter.size).toBe(1);
    vi.advanceTimersByTime(50);
    waiter.settle();
    await p;
    expect(done).toBe(true);
    expect(waiter.size).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("lost anders op na de time-out", async () => {
    const waiter = createRouteWaiter(1000);
    let done = false;
    const p = waiter.wait().then(() => (done = true));
    vi.advanceTimersByTime(999);
    await Promise.resolve();
    expect(done).toBe(false);
    vi.advanceTimersByTime(1);
    await p;
    expect(done).toBe(true);
    expect(waiter.size).toBe(0);
  });

  it("lost alle wachtenden tegelijk op", async () => {
    const waiter = createRouteWaiter(1000);
    const all = Promise.all([waiter.wait(), waiter.wait()]);
    waiter.settle();
    await all;
    expect(waiter.size).toBe(0);
  });
});

describe("sheetCloseFocusTarget", () => {
  it("kiest de balkknop zolang er iets gekozen is, anders het raster", () => {
    expect(sheetCloseFocusTarget(2)).toBe("bar");
    expect(sheetCloseFocusTarget(0)).toBe("grid");
  });
});

import { describe, expect, it } from "vitest";
import { KeyedMutex } from "./lock";

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe("KeyedMutex", () => {
  it("laat taken met dezelfde sleutel na elkaar lopen, in de volgorde van aanroepen", async () => {
    const mutex = new KeyedMutex();
    const log: string[] = [];

    await Promise.all([
      mutex.run("a", async () => { log.push("1 start"); await wait(20); log.push("1 einde"); }),
      mutex.run("a", async () => { log.push("2 start"); await wait(1); log.push("2 einde"); }),
      mutex.run("a", async () => { log.push("3 start"); log.push("3 einde"); }),
    ]);

    expect(log).toEqual(["1 start", "1 einde", "2 start", "2 einde", "3 start", "3 einde"]);
  });

  it("laat taken met verschillende sleutels tegelijk lopen", async () => {
    const mutex = new KeyedMutex();
    const log: string[] = [];

    await Promise.all([
      mutex.run("a", async () => { log.push("a start"); await wait(20); log.push("a einde"); }),
      mutex.run("b", async () => { log.push("b start"); log.push("b einde"); }),
    ]);

    expect(log).toEqual(["a start", "b start", "b einde", "a einde"]);
  });

  it("geeft het resultaat van de taak terug", async () => {
    expect(await new KeyedMutex().run("a", async () => 42)).toBe(42);
  });

  it("geeft het slot vrij als een taak faalt, en geeft de fout door", async () => {
    const mutex = new KeyedMutex();

    await expect(mutex.run("a", async () => { throw new Error("kapot"); })).rejects.toThrow("kapot");
    expect(await mutex.run("a", async () => "daarna")).toBe("daarna");
  });

  it("ruimt sleutels op zodat het geheugen niet onbeperkt groeit", async () => {
    const mutex = new KeyedMutex();
    await Promise.all(Array.from({ length: 50 }, (_, i) => mutex.run(`k${i}`, async () => i)));

    expect(mutex.size).toBe(0);
  });
});

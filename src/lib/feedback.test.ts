import { describe, expect, it } from "vitest";
import {
  MAX_CONTACT,
  MAX_TEXT,
  buildFeedback,
  feedbackPathname,
  parseSource,
  submitFeedback,
  type FeedbackStore,
} from "./feedback";

const NOW = new Date("2026-11-14T10:20:30.456Z");

function memoryStore(fail = false): FeedbackStore & { saved: { pathname: string; body: string }[] } {
  const saved: { pathname: string; body: string }[] = [];
  return {
    saved,
    async save(pathname, body) {
      if (fail) throw new Error("opslag stuk");
      saved.push({ pathname, body });
    },
  };
}

const deps = (store: FeedbackStore) => ({ store, now: () => NOW, random: () => "abc123def456" });

describe("buildFeedback", () => {
  it("bouwt een record met alleen antwoorden, tijdstip en bron", () => {
    const result = buildFeedback(
      { keuze: "verrassen", wekelijks: "misschien", mist: " te weinig vis ", allergie: "noten", contact: "a@b.nl", bron: "/demo" },
      NOW,
    );
    expect(result).toEqual({
      ok: true,
      record: {
        tijdstip: "2026-11-14T10:20:30.456Z",
        bron: "/demo",
        keuze: "verrassen",
        wekelijks: "misschien",
        mist: "te weinig vis",
        allergie: "noten",
        contact: "a@b.nl",
      },
    });
  });

  it("laat niet ingevulde velden weg", () => {
    const result = buildFeedback({ wekelijks: "ja", mist: "  ", keuze: "" }, NOW);
    expect(result.ok && result.record).toEqual({ tijdstip: NOW.toISOString(), bron: null, wekelijks: "ja" });
  });

  it("weigert een leeg formulier", () => {
    expect(buildFeedback({}, NOW)).toEqual({ ok: false, reason: "leeg" });
    expect(buildFeedback({ mist: " ", contact: "x@y.nl" }, NOW)).toEqual({ ok: false, reason: "leeg" });
  });

  it("telt alleen een contactadres niet als antwoord", () => {
    expect(buildFeedback({ contact: "x@y.nl", bron: "/demo" }, NOW).ok).toBe(false);
  });

  it("weigert een onbekende keuzewaarde", () => {
    expect(buildFeedback({ keuze: "iets anders", mist: "hoi" }, NOW)).toEqual({ ok: false, reason: "ongeldig" });
    expect(buildFeedback({ wekelijks: "altijd", mist: "hoi" }, NOW)).toEqual({ ok: false, reason: "ongeldig" });
  });

  it("kapt te lange tekst af op de limiet", () => {
    const result = buildFeedback({ mist: "x".repeat(MAX_TEXT + 500), allergie: "y".repeat(MAX_TEXT + 1), contact: "z".repeat(MAX_CONTACT + 50), wekelijks: "ja" }, NOW);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.record.mist).toHaveLength(MAX_TEXT);
    expect(result.record.allergie).toHaveLength(MAX_TEXT);
    expect(result.record.contact).toHaveLength(MAX_CONTACT);
  });

  it("herkent de honeypot", () => {
    expect(buildFeedback({ mist: "koop pillen", website: "http://spam.example" }, NOW)).toEqual({ ok: false, reason: "honeypot" });
  });

  it("slaat geen extra velden op, zoals een IP-adres of user agent", () => {
    const result = buildFeedback({ mist: "hoi", ip: "1.2.3.4", userAgent: "Mozilla", "x-forwarded-for": "1.2.3.4" }, NOW);
    expect(result.ok && Object.keys(result.record).sort()).toEqual(["bron", "mist", "tijdstip"]);
    expect(JSON.stringify(result)).not.toContain("1.2.3.4");
    expect(JSON.stringify(result)).not.toContain("Mozilla");
  });
});

describe("parseSource", () => {
  it("staat alleen demo-paden toe", () => {
    expect(parseSource("/demo")).toBe("/demo");
    expect(parseSource("/demo/kies")).toBe("/demo/kies");
    expect(parseSource("/demo/recept/pasta-pesto")).toBe("/demo/recept/pasta-pesto");
    expect(parseSource("/")).toBe("/");
  });

  it("weigert al het andere", () => {
    for (const bad of ["https://evil.example/demo", "//evil.example", "/menu/abc", "/demo?x=1", "/demo/../menu", "demo", "", undefined, "/demo/" + "a".repeat(200)]) {
      expect(parseSource(bad)).toBeNull();
    }
  });
});

describe("feedbackPathname", () => {
  it("zet datum en willekeurig deel in de bestandsnaam", () => {
    expect(feedbackPathname(NOW, "abc123def456")).toBe("feedback/2026-11-14T10-20-30-456Z-abc123def456.json");
  });
});

describe("submitFeedback", () => {
  it("slaat op en meldt ok", async () => {
    const store = memoryStore();
    const result = await submitFeedback({ mist: "meer vis", bron: "/demo" }, deps(store));
    expect(result).toEqual({ status: "ok" });
    expect(store.saved).toHaveLength(1);
    expect(store.saved[0].pathname).toBe("feedback/2026-11-14T10-20-30-456Z-abc123def456.json");
    expect(JSON.parse(store.saved[0].body)).toMatchObject({ mist: "meer vis", bron: "/demo", tijdstip: NOW.toISOString() });
  });

  it("meldt een fout als opslaan mislukt", async () => {
    expect(await submitFeedback({ mist: "hoi" }, deps(memoryStore(true)))).toEqual({ status: "fout" });
  });

  it("slaat bij de honeypot niets op", async () => {
    const store = memoryStore();
    const result = await submitFeedback({ mist: "hoi", website: "spam" }, deps(store));
    expect(result).toEqual({ status: "genegeerd" });
    expect(store.saved).toHaveLength(0);
  });

  it("slaat bij een leeg formulier niets op", async () => {
    const store = memoryStore();
    expect(await submitFeedback({}, deps(store))).toEqual({ status: "leeg" });
    expect(store.saved).toHaveLength(0);
  });

  it("slaat bij een onbekende keuze niets op", async () => {
    const store = memoryStore();
    expect(await submitFeedback({ keuze: "raar" }, deps(store))).toEqual({ status: "ongeldig" });
    expect(store.saved).toHaveLength(0);
  });

  it("bewaart geen IP-adres in het opgeslagen record", async () => {
    const store = memoryStore();
    await submitFeedback({ mist: "hoi", ip: "203.0.113.9", "x-forwarded-for": "203.0.113.9" }, deps(store));
    expect(store.saved[0].body).not.toContain("203.0.113.9");
    expect(Object.keys(JSON.parse(store.saved[0].body)).sort()).toEqual(["bron", "mist", "tijdstip"]);
  });
});

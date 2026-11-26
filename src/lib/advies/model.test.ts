import { describe, expect, it } from "vitest";
import { cliArgs, cliEnv, kiesLezer, kiesUitlegger, leesCliUitvoer, modelToegestaan } from "./model";

describe("modelToegestaan", () => {
  it("staat standaard uit, en buiten lokale ontwikkeling altijd", () => {
    expect(modelToegestaan({})).toBe(false);
    expect(modelToegestaan({ NODE_ENV: "development", WEEKMENU_ADVIES_MODEL: "claude-cli" })).toBe(true);
    expect(modelToegestaan({ NODE_ENV: "production", WEEKMENU_ADVIES_MODEL: "claude-cli" })).toBe(false);
    expect(modelToegestaan({ NODE_ENV: "development", VERCEL: "1", WEEKMENU_ADVIES_MODEL: "claude-cli" })).toBe(false);
    expect(modelToegestaan({ NODE_ENV: "development", WEEKMENU_ADVIES_MODEL: "iets" })).toBe(false);
  });
});
describe("claude-cli", () => {
  it("draait zonder tools, MCP, instellingen of opgeslagen sessie", () => {
    const a = cliArgs().join(" ");
    for (const deel of ["--tools  ", "--strict-mcp-config", "--setting-sources  ", "--no-session-persistence", "--disable-slash-commands"]) expect(`${a} `).toContain(deel);
  });
  it("geeft geen betaalde sleutel door, zodat alleen de bestaande login telt", () =>
    expect(cliEnv({ PATH: "/bin", HOME: "/h", ANTHROPIC_API_KEY: "x", ANTHROPIC_AUTH_TOKEN: "y", BLOB_READ_WRITE_TOKEN: "z", CLAUDECODE: "1" })).toEqual({ PATH: "/bin", HOME: "/h" }));
  it("leest tekst, tokens en kosten, en weigert een foutantwoord", () => {
    expect(leesCliUitvoer(JSON.stringify({ is_error: false, result: "{}", total_cost_usd: 0.01, usage: { input_tokens: 1, cache_read_input_tokens: 2, cache_creation_input_tokens: 3, output_tokens: 4 } }))).toMatchObject({ tekst: "{}", tokensIn: 6, tokensUit: 4, kostenUsd: 0.01 });
    expect(() => leesCliUitvoer(JSON.stringify({ is_error: true, result: "limiet" }))).toThrow();
    expect(() => leesCliUitvoer("geen json")).toThrow();
  });
});

it("de lezer en de uitleg staan zonder toestemming allebei uit", () => {
  expect(kiesLezer()).toBeNull();
  expect(kiesUitlegger()).toBeNull();
});

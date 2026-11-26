import { execFile } from "node:child_process";
import { tmpdir } from "node:os";
import { LEZER_SYSTEEM, type Lezer } from "./lezer";
import { SYSTEEM, type ModelAntwoord, type Uitlegger } from "./uitleg";

export const MODEL = "claude-haiku-5-5";

/** Alleen lokaal, en alleen als de eigenaar het zelf aanzet: een persoonlijke login hoort niet achter een publieke site. */
export function modelToegestaan(env: Record<string, string | undefined>): boolean {
  return env.NODE_ENV === "development" && !env.VERCEL && env.WEEKMENU_ADVIES_MODEL === "claude-cli";
}

/** Ook scripts mogen de persoonlijke login niet gebruiken in productie of op Vercel. */
export function modelVerboden(env: Record<string, string | undefined>): boolean {
  return env.NODE_ENV === "production" || Boolean(env.VERCEL);
}

export function cliArgs(systeem: string = SYSTEEM): string[] {
  return ["-p", "--model", MODEL, "--output-format", "json", "--tools", "", "--strict-mcp-config", "--setting-sources", "", "--no-session-persistence", "--disable-slash-commands", "--effort", "low", "--system-prompt", systeem];
}

/** Whitelist: geen API-sleutels of app-geheimen naar het kindproces. */
export function cliEnv(env: Record<string, string | undefined>): Record<string, string> {
  return Object.fromEntries(["PATH", "HOME", "USER", "LANG", "TMPDIR"].flatMap((k) => (env[k] ? [[k, env[k]!]] : [])));
}

export function leesCliUitvoer(stdout: string): ModelAntwoord {
  const d = JSON.parse(stdout);
  if (d.is_error !== false || typeof d.result !== "string") throw new Error("model gaf een fout");
  const u = d.usage ?? {};
  return {
    tekst: d.result, model: MODEL,
    tokensIn: (u.input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0),
    tokensUit: u.output_tokens, kostenUsd: d.total_cost_usd,
  };
}

/** De bestaande Claude Code-login, als los proces zonder gereedschap. Invoer via stdin. */
const viaCli = (systeem: string): Uitlegger => (invoer, signal) =>
  new Promise((resolve, reject) => {
    if (modelVerboden(process.env)) return reject(new Error("model niet toegestaan in productie"));
    const kind = execFile("claude", cliArgs(systeem), { cwd: tmpdir(), env: cliEnv(process.env) as NodeJS.ProcessEnv, signal, maxBuffer: 1_000_000 }, (fout, stdout) => {
      if (fout) return reject(new Error("modelproces mislukt"));
      try { resolve(leesCliUitvoer(stdout)); } catch (e) { reject(e); }
    });
    kind.stdin?.on("error", () => {});
    kind.stdin?.end(invoer);
  });

export const claudeCli: Uitlegger = viaCli(SYSTEEM);
export const claudeLezer: Lezer = viaCli(LEZER_SYSTEEM);

export function kiesLezer(): Lezer | null {
  return modelToegestaan(process.env) ? claudeLezer : null;
}

export function kiesUitlegger(): Uitlegger | null {
  return modelToegestaan(process.env) ? claudeCli : null;
}

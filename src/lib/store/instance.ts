import { join } from "node:path";
import { FileStore } from "./file";
import type { Store } from "./types";

/** Waar klantgegevens worden bewaard: WEEKMENU_DATA_DIR, anders data/runtime in de projectmap (staat in .gitignore). */
export function storeDir(env: Record<string, string | undefined> = process.env, cwd: string = process.cwd()): string {
  const configured = env.WEEKMENU_DATA_DIR?.trim();
  return configured ? configured : join(cwd, "data", "runtime");
}

/** Eén opslag per proces, gedeeld door alle pagina's en acties (ook als Next.js de module dupliceert). */
export function getStore(): Store {
  const holder = globalThis as { __weekmenuStore?: Store };
  return (holder.__weekmenuStore ??= new FileStore(storeDir()));
}

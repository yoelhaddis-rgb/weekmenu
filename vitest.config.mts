import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  // Componenttests (.test.tsx) renderen met de gewone React-JSX, zoals Next.js.
  oxc: { jsx: { runtime: "automatic" } },
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
    // Meerdere tests rekenen 12 weken menu's op de hele pool; alleen duurt dat ~2 s, maar in een volle run op een drukke
    // machine ruim langer dan de standaard 5 s. Zo falen ze niet op drukte.
    testTimeout: 30_000,
  },
});

import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/server.ts"],
  format: ["esm"],
  target: "node20",
  outDir: "dist",
  clean: true,
  sourcemap: true,
  splitting: false,
  // Keep native/CJS-heavy deps external so Render installs them normally.
  external: ["mongoose", "mongodb", "better-auth", "stripe", "express"],
});

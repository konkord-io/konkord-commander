import { resolve } from "node:path";
import { defineConfig } from "vite";

export default defineConfig({
  publicDir: false,
  build: {
    outDir: process.env.KONKORD_OUT_DIR ?? "dist",
    emptyOutDir: false,
    target: "chrome123",
    lib: {
      entry: resolve(import.meta.dirname, "src/content/index.ts"),
      formats: ["iife"],
      name: "KonkordContent",
      fileName: () => "content.js",
    },
  },
});

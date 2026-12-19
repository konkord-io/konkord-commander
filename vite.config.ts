import { resolve } from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  define: {
    __KONKORD_RELOAD_PORT__: "null",
  },
  build: {
    outDir: process.env.KONKORD_OUT_DIR ?? "dist",
    emptyOutDir: true,
    target: "chrome123",
    modulePreload: false,
    rollupOptions: {
      input: {
        background: resolve(import.meta.dirname, "src/background/index.ts"),
        palette: resolve(import.meta.dirname, "palette.html"),
        options: resolve(import.meta.dirname, "options.html"),
      },
      output: {
        entryFileNames: "[name].js",
        chunkFileNames: "chunks/[name]-[hash].js",
        assetFileNames: "assets/[name]-[hash][extname]",
      },
    },
  },
  test: {
    include: ["src/**/*.test.ts", "website/src/**/*.test.ts"],
  },
});

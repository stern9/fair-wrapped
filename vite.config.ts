import { defineConfig } from "vite";

export default defineConfig({
  base: "/",
  build: {
    outDir: "dist",
    sourcemap: false,
    // Evita inlining base64 de subsets .woff2 pequeños (bloqueado por CSP font-src 'self').
    assetsInlineLimit: 0,
  },
});

import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    // Keep all font assets as same-origin files so strict CSP `font-src 'self'` needs no `data:`.
    assetsInlineLimit: 0,
  },
  server: {
    port: 5173,
    proxy: {
      "/ws": {
        target: "ws://127.0.0.1:8787",
        ws: true,
      },
      "/health": {
        target: "http://127.0.0.1:8787",
      },
      "/ice": {
        target: "http://127.0.0.1:8787",
      },
      "/stats": {
        target: "http://127.0.0.1:8787",
      },
      "/api/admin": {
        target: "http://127.0.0.1:8787",
      },
      "/api/notes": {
        target: "http://127.0.0.1:8787",
      },
    },
  },
});

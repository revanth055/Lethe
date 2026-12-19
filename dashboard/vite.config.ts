import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  // GitHub Pages serves a project site at /Lethe/; local dev stays at /
  base: process.env.PAGES_BASE ?? "/",
  plugins: [react()],
  server: {
    port: 5175,
    proxy: {
      "/api": "http://127.0.0.1:8790",
      "/health": "http://127.0.0.1:8790"
    }
  }
});

import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // manifest: the server reads it to preload the right site's code (see server/seo.mjs)
  build: { manifest: true },
  // the SEO renderer (dist-seo/render.js) is self-contained so the server needs nothing else to run it
  ssr: { noExternal: true },
  server: { port: 5173, proxy: { "/api": "http://localhost:3000", "/go": "http://localhost:3000" } },
});

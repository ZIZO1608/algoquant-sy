import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ isSsrBuild }) => ({
  plugins: [react()],
  // manifest: the server reads it to preload the right site's code (see server/seo.mjs).
  // The SEO renderer build (dist-seo) needs no copy of public/.
  build: { manifest: true, copyPublicDir: !isSsrBuild },
  // the SEO renderer (dist-seo/render.js) is self-contained so the server needs nothing else to run it
  ssr: { noExternal: true },
  server: { port: 5173, proxy: { "/api": "http://localhost:3000", "/go": "http://localhost:3000" } },
}));

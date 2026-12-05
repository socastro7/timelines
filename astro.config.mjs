// @ts-check
import react from "@astrojs/react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "astro/config";

// Fully static: every page is built once from the files in src/content. No server, no database.
export default defineConfig({
  // Published on GitHub Pages under the repository's name.
  site: "https://socastro7.github.io",
  base: "/timelines",
  integrations: [react()],
  // Menu links start loading on hover, so switching subjects feels instant.
  prefetch: { prefetchAll: true, defaultStrategy: "hover" },
  vite: { plugins: [tailwindcss()] },
});

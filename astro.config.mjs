// @ts-check
import react from "@astrojs/react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "astro/config";

// Fully static: every page is built once from the files in src/content. No server, no database.
export default defineConfig({
  integrations: [react()],
  vite: { plugins: [tailwindcss()] },
});

import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { apercuCatalogue } from "./scripts/catalogue/vite-apercu.mjs";

export default defineConfig({
  plugins: [react(), tailwindcss(), apercuCatalogue()],
  server: {
    // Les scripts du catalogue écrivent des milliers de fichiers dans data/ :
    // sans cette exclusion, l'observateur de Vite sature et le serveur ne répond plus.
    watch: { ignored: ["**/data/**", "**/scripts/catalogue/**"] },
    // Catalogue en développement : API publique en lecture seule du site en ligne (base D1)
    proxy: {
      "/api/articles": {
        target: "https://rework-archive.pages.dev",
        changeOrigin: true,
      },
    },
  },
});

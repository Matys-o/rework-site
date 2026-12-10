import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { apercuCatalogue } from "./scripts/catalogue/vite-apercu.mjs";

/**
 * Recherche par photo : transformers.js charge le moteur ONNX (WebAssembly, ~27 Mo) depuis jsDelivr à l'exécution.
 * Vite le copie quand même dans le build, et ce fichier dépasse la limite de 25 Mo par fichier de Cloudflare Pages :
 * on le retire du build (il n'y est jamais lu).
 */
function sansMoteurOnnx(): Plugin {
  return {
    name: "sans-moteur-onnx",
    apply: "build",
    generateBundle(_, bundle) {
      for (const nom of Object.keys(bundle))
        if (/ort-wasm[^/]*\.wasm$/.test(nom)) delete bundle[nom];
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), apercuCatalogue(), sansMoteurOnnx()],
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

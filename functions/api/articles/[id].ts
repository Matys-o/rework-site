// Cloudflare Pages Function — GET /api/articles/:id : fiche complète d'un article (photos, tailles, matières…).
// Un article retiré du site de la marque reste lisible (retire: true) pour les liens déjà partagés.
import { ficheArticle } from "../../../src/lib/catalogue/serveur";
import { avecCache, json, type ContexteCatalogue } from "../articles";

export const onRequestGet = (ctx: ContexteCatalogue) => {
  const id = String(ctx.params?.id ?? "");
  if (!/^[a-z0-9-]{1,200}$/.test(id)) return json(400, { erreur: "invalide" });
  return avecCache(ctx, 300, async (db) => {
    const fiche = await ficheArticle(db, id);
    return fiche ? json(200, fiche) : json(404, { erreur: "introuvable" });
  });
};

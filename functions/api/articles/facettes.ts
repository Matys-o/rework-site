// Cloudflare Pages Function — GET /api/articles/facettes : couleurs, tailles, catégories, matières, genres et marques
// réellement présents dans le catalogue, avec leur nombre d'articles. C'est cette liste qui alimente les filtres.
import { toutesFacettes } from "../../../src/lib/catalogue/serveur";
import { avecCache, json, type ContexteCatalogue } from "../articles";

export const onRequestGet = (ctx: ContexteCatalogue) =>
  avecCache(ctx, 3600, async (db) => json(200, await toutesFacettes(db)));

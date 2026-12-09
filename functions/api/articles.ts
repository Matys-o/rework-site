// Cloudflare Pages Function — GET /api/articles : recherche dans le catalogue d'articles (base D1 « CATALOGUE »).
// ?q=&categorie=&genre=&couleur=&taille=&prixMin=&prixMax=&marque=&matiere=&dispo=1&tri=pertinence|prix|prix-desc|nouveau&page=
// Valeurs multiples séparées par des virgules. 24 articles par page + comptes par valeur de filtre.
// Lecture seule, rien n'est journalisé hormis la durée : aucune donnée de visiteur n'est conservée.
import {
  chercherArticles,
  lireFiltres,
  type D1Base,
} from "../../src/lib/catalogue/serveur";

export type ContexteCatalogue = {
  request: Request;
  env: { CATALOGUE?: D1Base };
  params?: Record<string, string>;
  waitUntil: (p: Promise<unknown>) => void;
};

export const json = (statut: number, corps: unknown, cache = "no-store") =>
  new Response(JSON.stringify(corps), {
    status: statut,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": cache,
    },
  });

/**
 * Réponse mise en cache sur le point de présence Cloudflare (Cache API) : le catalogue ne change qu'une fois par nuit,
 * les combinaisons de filtres fréquentes ne touchent donc la base qu'une fois toutes les `secondes`.
 */
export async function avecCache(
  ctx: ContexteCatalogue,
  secondes: number,
  calcul: (db: D1Base) => Promise<Response>,
): Promise<Response> {
  if (!ctx.env.CATALOGUE) return json(503, { erreur: "indisponible" });
  const cache = (globalThis as unknown as { caches?: { default?: Cache } })
    .caches?.default;
  const cle = new Request(new URL(ctx.request.url).toString(), {
    method: "GET",
  });
  const enCache = await cache?.match(cle).catch(() => undefined);
  if (enCache) return enCache;
  const debut = Date.now();
  try {
    const reponse = await calcul(ctx.env.CATALOGUE);
    if (reponse.status === 200) {
      reponse.headers.set("cache-control", `public, max-age=${secondes}`);
      if (cache) ctx.waitUntil(cache.put(cle, reponse.clone()).catch(() => {}));
    }
    return reponse;
  } catch (e) {
    console.error(
      `catalogue : échec après ${Date.now() - debut} ms`,
      e instanceof Error ? e.message : "",
    );
    return json(500, { erreur: "erreur" });
  }
}

export const onRequestGet = (ctx: ContexteCatalogue) =>
  avecCache(ctx, 300, async (db) =>
    json(
      200,
      await chercherArticles(
        db,
        lireFiltres(new URL(ctx.request.url).searchParams),
      ),
    ),
  );

// Cloudflare Pages Function — POST /api/articles/visuel : pièces visuellement proches d'une photo.
// Le navigateur calcule lui-même le vecteur de la photo (MobileCLIP, src/lib/catalogue/visuel.ts) : la photo ne quitte
// jamais l'appareil, seuls 192 nombres arrivent ici. Corps : { vecteur: number[192], categorie?, genre?, prixMax?… }.
// Rien n'est journalisé ni conservé.
import { articlesParProximite, lireFiltres, type D1Base } from "../../../src/lib/catalogue/serveur";
import { DIMENSIONS_VISUEL } from "../../../src/lib/catalogue/types";
import { json } from "../articles";

type IndexVisuel = {
  query: (
    vecteur: number[],
    options: { topK: number; returnMetadata: "all" | "none" | "indexed" },
  ) => Promise<{ matches: { id: string; score: number; metadata?: Record<string, unknown> }[] }>;
};

type Contexte = {
  request: Request;
  env: { CATALOGUE?: D1Base; VISUEL?: IndexVisuel };
};

const TAILLE_MAX = 8_000; // octets : 192 nombres en JSON + quelques filtres

export async function onRequestPost({ request, env }: Contexte) {
  if (!env.CATALOGUE || !env.VISUEL) return json(503, { erreur: "indisponible" });
  const texte = await request.text();
  if (texte.length > TAILLE_MAX) return json(413, { erreur: "trop-long" });
  let corps: Record<string, unknown>;
  try {
    corps = JSON.parse(texte);
  } catch {
    return json(400, { erreur: "invalide" });
  }
  const v = corps.vecteur;
  if (
    !Array.isArray(v) ||
    v.length !== DIMENSIONS_VISUEL ||
    !v.every((x) => typeof x === "number" && Number.isFinite(x) && Math.abs(x) <= 1)
  )
    return json(400, { erreur: "invalide" });

  // Mêmes filtres que GET /api/articles (catégorie, genre, couleur, taille, prix, marque…)
  const p = new URLSearchParams();
  for (const [k, val] of Object.entries(corps))
    if (k !== "vecteur" && (typeof val === "string" || typeof val === "number")) p.set(k, String(val));
  const filtres = lireFiltres(p);

  try {
    // 50 = maximum de Vectorize quand on demande les métadonnées (l'id complet de l'article y est rangé)
    const { matches } = await env.VISUEL.query(v as number[], { topK: 50, returnMetadata: "all" });
    const proches = matches.flatMap((m) =>
      typeof m.metadata?.a === "string" ? [{ id: m.metadata.a, score: m.score }] : [],
    );
    return json(200, await articlesParProximite(env.CATALOGUE, proches, filtres));
  } catch (e) {
    console.error("visuel :", e instanceof Error ? e.message : "");
    return json(500, { erreur: "erreur" });
  }
}

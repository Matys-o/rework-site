// Cloudflare Pages Function — POST /api/articles/visuel : pièces visuellement proches d'une photo.
// Le navigateur calcule lui-même le vecteur de la photo (MobileCLIP, src/lib/catalogue/visuel.ts) : la photo ne quitte
// jamais l'appareil, seuls 192 nombres arrivent ici. Corps : { vecteur: number[192], categorie?, genre?, prixMax?… }.
// Rien n'est journalisé ni conservé.
import {
  chercherParPhoto,
  lireFiltres,
  vecteurPropre,
  type D1Base,
  type IndexVisuel,
} from "../../../src/lib/catalogue/serveur";
import { json } from "../articles";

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
  const vecteur = vecteurPropre(corps.vecteur);
  if (!vecteur) return json(400, { erreur: "invalide" });

  // Mêmes filtres que GET /api/articles (catégorie, genre, couleur, taille, prix, marque…)
  const p = new URLSearchParams();
  for (const [k, val] of Object.entries(corps))
    if (k !== "vecteur" && (typeof val === "string" || typeof val === "number")) p.set(k, String(val));

  try {
    return json(200, await chercherParPhoto(env.CATALOGUE, env.VISUEL, vecteur, lireFiltres(p)));
  } catch (e) {
    console.error("visuel :", e instanceof Error ? e.message : "");
    return json(500, { erreur: "erreur" });
  }
}

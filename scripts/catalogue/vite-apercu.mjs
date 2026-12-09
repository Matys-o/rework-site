import fs from "node:fs/promises";
import path from "node:path";
import { MARQUES_ECARTEES } from "./config.mjs";

/**
 * Aperçu PROVISOIRE du catalogue, en développement seulement (`apply: "serve"`).
 * GET /__apercu-catalogue.json?marque=20,39&categorie=t-shirt&couleur=noir&taille=M&genre=homme
 *     &prix=100-250&q=chemise&tri=prix-asc&page=1
 * Filtre tous les articles normalisés de data/catalogue/articles/*.json et renvoie une page de résultats
 * + les compteurs de chaque filtre (calculés avec les AUTRES filtres actifs, comme la page Marques).
 * Rien n'est copié dans le build : préfigure l'API D1 de la phase 3.
 */

const PAR_PAGE = 48;
const DIMENSIONS = ["marque", "categorie", "couleur", "taille", "genre", "prix"];

/** Tranches de prix (EUR). */
export const TRANCHES_PRIX = [
  { id: "0-100", min: 0, max: 100 },
  { id: "100-250", min: 100, max: 250 },
  { id: "250-500", min: 250, max: 500 },
  { id: "500-1000", min: 500, max: 1000 },
  { id: "1000+", min: 1000, max: Infinity },
];

/** Image d'origine en version légère (~400 px) quand le CDN le permet : pas de HD. */
function legere(src) {
  try {
    const u = new URL(src);
    if (/cdn\.shopify\.com|\/cdn\/shop\//.test(u.href)) u.searchParams.set("width", "400");
    else if (/demandware\.static|\/dw\/image\//.test(u.href)) {
      u.searchParams.set("sw", "400");
      u.searchParams.delete("sh");
    }
    return u.href;
  } catch {
    return src;
  }
}

const sansAccents = (s) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

const tranche = (p) => (p == null ? null : (TRANCHES_PRIX.find((t) => p >= t.min && p < t.max)?.id ?? null));

// Index en mémoire, version allégée, rechargé quand un fichier d'articles change.
let index = { signature: "", articles: [] };

async function charger(dossier) {
  let fichiers = [];
  try {
    fichiers = (await fs.readdir(dossier)).filter((n) => n.endsWith(".json"));
  } catch {
    return [];
  }
  const stats = await Promise.all(fichiers.map((f) => fs.stat(path.join(dossier, f))));
  const signature = fichiers.map((f, i) => f + ":" + stats[i].mtimeMs).join("|");
  if (signature === index.signature) return index.articles;

  const articles = [];
  for (const f of fichiers) {
    let liste;
    try {
      liste = JSON.parse(await fs.readFile(path.join(dossier, f), "utf8"));
    } catch {
      continue; // fichier en cours d'écriture : repris au prochain appel
    }
    if (!Array.isArray(liste) || !liste.length || MARQUES_ECARTEES[liste[0].brandId]) continue;
    liste.forEach((a, rang) => {
      const familles = [...new Set((a.couleurs ?? []).map((c) => c.famille).filter(Boolean))];
      const tailles = [...new Set((a.tailles ?? []).filter((t) => t.dispo !== false).map((t) => t.normalisee).filter(Boolean))];
      articles.push({
        id: a.id,
        brandId: a.brandId,
        nom: a.nom,
        url: a.url,
        categorie: a.categorie,
        genre: a.genre ?? null,
        prixEUR: a.prixEUR ?? null,
        familles,
        tailles,
        image: a.images?.[0] ? legere(a.images[0]) : null,
        // Ordre par défaut : on alterne les marques (rang dans la marque), pour ne pas voir 300 Needles d'affilée.
        rang,
        _recherche: sansAccents(a.nom + " " + a.categorie),
        _tranche: tranche(a.prixEUR),
      });
    });
  }
  index = { signature, articles };
  return articles;
}

/** Valeurs d'un article pour une dimension (plusieurs possibles pour couleur et taille). */
function valeurs(a, dim) {
  switch (dim) {
    case "marque":
      return [String(a.brandId)];
    case "categorie":
      return [a.categorie];
    case "couleur":
      return a.familles;
    case "taille":
      return a.tailles;
    case "genre":
      return a.genre ? [a.genre] : [];
    case "prix":
      return a._tranche ? [a._tranche] : [];
  }
  return [];
}

// Sans filtre de catégorie, les objets « lifestyle » (maison, livres, parfums…) restent hors des résultats vêtements.
const correspond = (a, dim, choix) =>
  !choix.length ? dim !== "categorie" || a.categorie !== "lifestyle" : valeurs(a, dim).some((v) => choix.includes(v));

function traiter(articles, params) {
  const selection = Object.fromEntries(DIMENSIONS.map((d) => [d, (params.get(d) ?? "").split(",").filter(Boolean)]));
  const q = sansAccents(params.get("q") ?? "").trim();
  const mots = q ? q.split(/\s+/) : [];
  const base = mots.length ? articles.filter((a) => mots.every((m) => a._recherche.includes(m))) : articles;

  // Compteurs : pour chaque dimension, on applique tous les filtres sauf le sien.
  const comptes = Object.fromEntries(DIMENSIONS.map((d) => [d, {}]));
  const resultats = [];
  for (const a of base) {
    const ok = DIMENSIONS.map((d) => correspond(a, d, selection[d]));
    const nbKo = ok.filter((x) => !x).length;
    if (nbKo === 0) resultats.push(a);
    if (nbKo > 1) continue;
    DIMENSIONS.forEach((d, i) => {
      if (nbKo === 1 && ok[i]) return; // l'échec vient d'une autre dimension
      for (const v of valeurs(a, d)) comptes[d][v] = (comptes[d][v] ?? 0) + 1;
    });
  }

  const tri = params.get("tri");
  if (tri === "prix-asc") resultats.sort((x, y) => (x.prixEUR ?? Infinity) - (y.prixEUR ?? Infinity));
  else if (tri === "prix-desc") resultats.sort((x, y) => (y.prixEUR ?? -1) - (x.prixEUR ?? -1));
  else resultats.sort((x, y) => x.rang - y.rang || x.brandId - y.brandId);

  const page = Math.max(1, Number(params.get("page")) || 1);
  const prix = resultats.map((a) => a.prixEUR).filter((p) => p != null);
  return {
    total: resultats.length,
    page,
    parPage: PAR_PAGE,
    prixMin: prix.length ? Math.min(...prix) : null,
    prixMax: prix.length ? Math.max(...prix) : null,
    comptes,
    articles: resultats
      .slice(0, page * PAR_PAGE)
      .map(({ rang: _r, _recherche, _tranche, familles, tailles: _t, ...a }) => ({ ...a, famille: familles[0] ?? null })),
  };
}

/** @returns {import("vite").Plugin} */
export function apercuCatalogue() {
  return {
    name: "rework-apercu-catalogue",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use("/__apercu-catalogue.json", async (req, res) => {
        const dossier = path.resolve(server.config.root, "data/catalogue/articles");
        const params = new URL(req.originalUrl ?? req.url ?? "", "http://x").searchParams;
        let corps;
        try {
          corps = traiter(await charger(dossier), params);
        } catch (e) {
          res.statusCode = 500;
          corps = { erreur: String(e?.message ?? e) };
        }
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        res.setHeader("Cache-Control", "no-store");
        res.end(JSON.stringify(corps));
      });
    },
  };
}

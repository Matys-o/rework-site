// Requêtes du catalogue sur D1 (importé UNIQUEMENT par functions/api/articles*, jamais par le navigateur).
// Lecture seule : aucune requête ne modifie la base ; l'import se fait la nuit (scripts/catalogue/import-d1.mjs).
// Pas de scraping au moment de la consultation : tout vient du dernier relevé.
import { MARQUES } from "../../data/brands";
import { lienMarque } from "../liens";
import {
  DIMENSIONS_CATALOGUE,
  DIMENSIONS_VISUEL,
  TRIS_CATALOGUE,
  type ArticleFiche,
  type ArticleListe,
  type DimensionCatalogue,
  type Facettes,
  type ReponseArticles,
  type ReponseFacettes,
  type ReponseVisuel,
  type TriCatalogue,
} from "./types";

// ── Types D1 minimaux (évite une dépendance à @cloudflare/workers-types) ──
type D1Resultat<T> = { results: T[] };
type D1Requete = {
  bind: (...valeurs: unknown[]) => D1Requete;
  all: <T = Record<string, unknown>>() => Promise<D1Resultat<T>>;
  first: <T = Record<string, unknown>>() => Promise<T | null>;
};
export type D1Base = {
  prepare: (sql: string) => D1Requete;
  batch: <T = Record<string, unknown>>(
    requetes: D1Requete[],
  ) => Promise<D1Resultat<T>[]>;
};

export const PAR_PAGE = 24;
const VALEURS_MAX = 40;

const MARQUE_PAR_ID = new Map(MARQUES.map((m) => [m.id, m]));
const ID_PAR_SLUG = new Map(MARQUES.map((m) => [m.slug, m.id]));

export type Filtres = {
  mots: string[];
  categorie: string[];
  genre: string[];
  couleur: string[];
  taille: string[];
  matiere: string[];
  marque: number[];
  prixMin: number | null;
  prixMax: number | null;
  dispo: boolean;
  tri: TriCatalogue;
  page: number;
};

const liste = (p: URLSearchParams, cle: string) =>
  [
    ...new Set(
      p
        .getAll(cle)
        .flatMap((v) => v.split(","))
        .map((v) => v.trim())
        .filter((v) => v && v.length <= 60),
    ),
  ].slice(0, VALEURS_MAX);

const sansAccents = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

const nombreOuNull = (v: string | null) => {
  if (v == null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : null;
};

/** Paramètres d'URL → filtres propres (valeurs bornées, inconnues ignorées) */
export function lireFiltres(p: URLSearchParams): Filtres {
  const tri = p.get("tri") as TriCatalogue;
  return {
    mots: sansAccents((p.get("q") ?? "").slice(0, 100))
      .split(/[\s,;]+/)
      .filter((m) => m.length >= 2)
      .slice(0, 6),
    categorie: liste(p, "categorie"),
    genre: liste(p, "genre"),
    couleur: liste(p, "couleur"),
    taille: liste(p, "taille"),
    matiere: liste(p, "matiere"),
    // marque=20 ou marque=acne-studios (lien « Voir tout » des fiches marque)
    marque: liste(p, "marque")
      .map((v) => (/^\d+$/.test(v) ? Number(v) : ID_PAR_SLUG.get(v)))
      .filter((v): v is number => typeof v === "number"),
    prixMin: nombreOuNull(p.get("prixMin")),
    prixMax: nombreOuNull(p.get("prixMax")),
    dispo: p.get("dispo") === "1",
    tri: TRIS_CATALOGUE.includes(tri) ? tri : "pertinence",
    page: Math.min(500, Math.max(1, Math.floor(Number(p.get("page")) || 1))),
  };
}

const marques = (n: number) => Array(n).fill("?").join(", ");

/** Mots → expression FTS5 sûre : lettres et chiffres seulement, chaque mot entre guillemets avec préfixe (« "cardi"* ») */
function expressionFts(mots: string[]) {
  const propres = mots
    .map((m) => m.replace(/[^a-z0-9]/g, ""))
    .filter((m) => m.length >= 2);
  return propres.length ? propres.map((m) => `"${m}"*`).join(" ") : null;
}

/** Clause WHERE de tous les filtres, sauf éventuellement une dimension (pour ses propres comptes) */
function conditions(f: Filtres, sauf?: DimensionCatalogue) {
  const sql = ["a.retire = 0"];
  const valeurs: unknown[] = [];
  if (sauf !== "categorie") {
    if (f.categorie.length) {
      sql.push(`a.categorie IN (${marques(f.categorie.length)})`);
      valeurs.push(...f.categorie);
    } else sql.push("a.categorie <> 'lifestyle'"); // objets maison, livres… hors des résultats vêtements par défaut
  }
  if (sauf !== "genre" && f.genre.length) {
    // Homme ou femme incluent les pièces mixtes
    const g = [
      ...new Set(
        f.genre.flatMap((x) =>
          x === "homme" || x === "femme" ? [x, "mixte"] : [x],
        ),
      ),
    ];
    sql.push(`a.genre IN (${marques(g.length)})`);
    valeurs.push(...g);
  }
  if (sauf !== "marque" && f.marque.length) {
    sql.push(`a.brand_id IN (${marques(f.marque.length)})`);
    valeurs.push(...f.marque);
  }
  if (sauf !== "couleur" && f.couleur.length) {
    sql.push(
      `EXISTS (SELECT 1 FROM article_couleurs c WHERE c.article_id = a.id AND c.famille IN (${marques(f.couleur.length)}))`,
    );
    valeurs.push(...f.couleur);
  }
  if (sauf !== "taille" && f.taille.length) {
    sql.push(
      `EXISTS (SELECT 1 FROM article_tailles t WHERE t.article_id = a.id AND t.dispo = 1 AND t.normalisee IN (${marques(f.taille.length)}))`,
    );
    valeurs.push(...f.taille);
  }
  if (sauf !== "matiere" && f.matiere.length) {
    sql.push(
      `EXISTS (SELECT 1 FROM article_matieres x WHERE x.article_id = a.id AND x.matiere IN (${marques(f.matiere.length)}))`,
    );
    valeurs.push(...f.matiere);
  }
  if (f.prixMin != null) {
    sql.push("a.prix_eur >= ?");
    valeurs.push(f.prixMin);
  }
  if (f.prixMax != null) {
    sql.push("a.prix_eur <= ?");
    valeurs.push(f.prixMax);
  }
  if (f.dispo) sql.push("a.dispo = 1");
  // Recherche texte par l'index plein texte : chaque mot doit apparaître (préfixe accepté)
  const fts = expressionFts(f.mots);
  if (fts) {
    sql.push(
      "a.id IN (SELECT id FROM articles_fts WHERE articles_fts MATCH ?)",
    );
    valeurs.push(fts);
  }
  return { where: sql.join(" AND "), valeurs };
}

/** Requêtes de comptes par valeur d'une dimension (avec les AUTRES filtres) */
function requeteFacette(db: D1Base, f: Filtres, dim: DimensionCatalogue) {
  const { where, valeurs } = conditions(f, dim);
  const sql = {
    categorie: `SELECT a.categorie AS v, COUNT(*) AS n FROM articles a WHERE ${where} GROUP BY v`,
    genre: `SELECT a.genre AS v, COUNT(*) AS n FROM articles a WHERE ${where} AND a.genre IS NOT NULL GROUP BY v`,
    marque: `SELECT a.brand_id AS v, COUNT(*) AS n FROM articles a WHERE ${where} GROUP BY v`,
    couleur: `SELECT c.famille AS v, COUNT(DISTINCT a.id) AS n FROM articles a JOIN article_couleurs c ON c.article_id = a.id WHERE ${where} AND c.famille IS NOT NULL GROUP BY v`,
    taille: `SELECT t.normalisee AS v, COUNT(DISTINCT a.id) AS n FROM articles a JOIN article_tailles t ON t.article_id = a.id WHERE ${where} AND t.dispo = 1 GROUP BY v`,
    matiere: `SELECT x.matiere AS v, COUNT(DISTINCT a.id) AS n FROM articles a JOIN article_matieres x ON x.article_id = a.id WHERE ${where} GROUP BY v`,
  }[dim];
  return db.prepare(sql).bind(...valeurs);
}

const enObjet = (lignes: { v: string | number; n: number }[]) =>
  Object.fromEntries(
    lignes.filter((l) => l.v != null).map((l) => [String(l.v), l.n]),
  );

/** Image d'origine en version légère (~400 px) quand le CDN le permet : jamais de HD republiée */
export function legere(src: string | undefined | null, largeur = 400) {
  if (!src) return null;
  try {
    const u = new URL(src);
    if (/cdn\.shopify\.com|\/cdn\/shop\//.test(u.href))
      u.searchParams.set("width", String(largeur));
    else if (/demandware\.static|\/dw\/image\//.test(u.href)) {
      u.searchParams.set("sw", String(largeur));
      u.searchParams.delete("sh");
    }
    return u.href;
  } catch {
    return null;
  }
}

type LigneArticle = {
  id: string;
  brand_id: number;
  nom: string;
  url: string;
  categorie: string;
  genre: string | null;
  prix: number | null;
  devise: string | null;
  prix_eur: number | null;
  dispo: number;
  images: string | null;
  miniature: string | null;
  releve_le: string | null;
  familles: string | null;
};

const COLONNES_LISTE = `a.id, a.brand_id, a.nom, a.url, a.categorie, a.genre, a.prix, a.devise, a.prix_eur, a.dispo, a.images, a.miniature, a.releve_le,
  (SELECT group_concat(DISTINCT c.famille) FROM article_couleurs c WHERE c.article_id = a.id AND c.famille IS NOT NULL) AS familles`;

const lireImages = (v: string | null): string[] => {
  try {
    const t = JSON.parse(v ?? "[]");
    return Array.isArray(t)
      ? t.filter((x): x is string => typeof x === "string")
      : [];
  } catch {
    return [];
  }
};

function versListe(l: LigneArticle): ArticleListe {
  const m = MARQUE_PAR_ID.get(l.brand_id);
  return {
    id: l.id,
    brandId: l.brand_id,
    marque: m?.nom ?? String(l.brand_id),
    ficheMarque: m ? lienMarque(m.slug) : "",
    nom: l.nom,
    url: l.url,
    categorie: l.categorie,
    genre: l.genre,
    prix: l.prix,
    devise: l.devise,
    prixEUR: l.prix_eur == null ? null : Math.round(l.prix_eur * 100) / 100,
    couleurs: l.familles ? l.familles.split(",") : [],
    dispo: l.dispo === 1,
    image: legere(lireImages(l.images)[0]),
    miniature: l.miniature,
    releveLe: l.releve_le,
  };
}

function ordre(f: Filtres): { sql: string; valeurs: unknown[] } {
  switch (f.tri) {
    case "prix":
      return { sql: "a.prix_eur IS NULL, a.prix_eur ASC, a.id", valeurs: [] };
    case "prix-desc":
      return { sql: "a.prix_eur IS NULL, a.prix_eur DESC, a.id", valeurs: [] };
    case "nouveau":
      return { sql: "a.ajoute_le DESC, a.melange", valeurs: [] };
    default:
      // Pertinence : avec une recherche, le mot dans le NOM d'abord ; sinon les marques alternent
      return f.mots.length
        ? {
            sql: "CASE WHEN instr(lower(a.nom), ?) > 0 THEN 0 ELSE 1 END, a.melange",
            valeurs: [f.mots[0]],
          }
        : { sql: "a.melange", valeurs: [] };
  }
}

async function dernierReleve(db: D1Base) {
  const r = await db
    .prepare("SELECT valeur FROM catalogue_meta WHERE cle = 'dernier_import'")
    .first<{ valeur: string }>();
  return r?.valeur ?? null;
}

/** GET /api/articles */
export async function chercherArticles(
  db: D1Base,
  f: Filtres,
): Promise<ReponseArticles> {
  const { where, valeurs } = conditions(f);
  const o = ordre(f);
  const requetes = [
    db
      .prepare(
        `SELECT COUNT(*) AS total, MIN(a.prix_eur) AS min, MAX(a.prix_eur) AS max FROM articles a WHERE ${where}`,
      )
      .bind(...valeurs),
    db
      .prepare(
        `SELECT ${COLONNES_LISTE} FROM articles a WHERE ${where} ORDER BY ${o.sql} LIMIT ? OFFSET ?`,
      )
      .bind(...valeurs, ...o.valeurs, PAR_PAGE, (f.page - 1) * PAR_PAGE),
    ...DIMENSIONS_CATALOGUE.map((d) => requeteFacette(db, f, d)),
    db.prepare(
      "SELECT valeur FROM catalogue_meta WHERE cle = 'dernier_import'",
    ),
  ];
  const [compte, lignes, ...reste] = await db.batch(requetes);
  const meta = reste.pop() as D1Resultat<{ valeur: string }>;
  const c = (compte.results[0] ?? {}) as {
    total?: number;
    min?: number | null;
    max?: number | null;
  };
  return {
    total: c.total ?? 0,
    page: f.page,
    parPage: PAR_PAGE,
    articles: (lignes.results as LigneArticle[]).map(versListe),
    facettes: Object.fromEntries(
      DIMENSIONS_CATALOGUE.map((d, i) => [
        d,
        enObjet(reste[i].results as { v: string; n: number }[]),
      ]),
    ) as Facettes,
    prix: { min: c.min ?? null, max: c.max ?? null },
    releveLe: meta.results[0]?.valeur ?? null,
  };
}

/** GET /api/articles/facettes : valeurs réellement présentes dans le catalogue (alimente les filtres) */
export async function toutesFacettes(db: D1Base): Promise<ReponseFacettes> {
  const f = lireFiltres(new URLSearchParams());
  const { where, valeurs } = conditions(f, "categorie"); // toutes les catégories, lifestyle compris
  const [compte, ...reste] = await db.batch([
    db
      .prepare(
        `SELECT COUNT(*) AS total, MIN(a.prix_eur) AS min, MAX(a.prix_eur) AS max FROM articles a WHERE ${where}`,
      )
      .bind(...valeurs),
    ...DIMENSIONS_CATALOGUE.map((d) => requeteFacette(db, f, d)),
  ]);
  const c = (compte.results[0] ?? {}) as {
    total?: number;
    min?: number | null;
    max?: number | null;
  };
  return {
    total: c.total ?? 0,
    facettes: Object.fromEntries(
      DIMENSIONS_CATALOGUE.map((d, i) => [
        d,
        enObjet(reste[i].results as { v: string; n: number }[]),
      ]),
    ) as Facettes,
    prix: { min: c.min ?? null, max: c.max ?? null },
    releveLe: await dernierReleve(db),
  };
}

/** GET /api/articles/:id */
export async function ficheArticle(
  db: D1Base,
  id: string,
): Promise<ArticleFiche | null> {
  const [a, couleurs, tailles, matieres] = await db.batch([
    db
      .prepare(
        `SELECT ${COLONNES_LISTE}, a.description, a.retire, a.ajoute_le FROM articles a WHERE a.id = ?`,
      )
      .bind(id),
    db
      .prepare("SELECT nom, famille FROM article_couleurs WHERE article_id = ?")
      .bind(id),
    db
      .prepare(
        "SELECT label, normalisee, dispo FROM article_tailles WHERE article_id = ?",
      )
      .bind(id),
    db
      .prepare("SELECT matiere FROM article_matieres WHERE article_id = ?")
      .bind(id),
  ]);
  const l = a.results[0] as
    | (LigneArticle & {
        description: string | null;
        retire: number;
        ajoute_le: string | null;
      })
    | undefined;
  if (!l) return null;
  return {
    ...versListe(l),
    description: l.description,
    images: lireImages(l.images).map((s) => legere(s, 800) ?? s),
    couleursDetail: couleurs.results as {
      nom: string | null;
      famille: string | null;
    }[],
    tailles: (
      tailles.results as { label: string; normalisee: string; dispo: number }[]
    ).map((t) => ({ ...t, dispo: t.dispo === 1 })),
    matieres: (matieres.results as { matiere: string }[]).map((m) => m.matiere),
    retire: l.retire === 1,
    ajouteLe: l.ajoute_le,
  };
}

/**
 * Recherche visuelle : articles des ids renvoyés par Vectorize (du plus proche au moins proche), restreints aux
 * articles encore en ligne et aux filtres demandés (catégorie, genre, prix…). L'ordre de Vectorize est conservé.
 */
export async function articlesParProximite(
  db: D1Base,
  proches: { id: string; score: number }[],
  f: Filtres,
): Promise<ReponseVisuel> {
  const ids = [...new Set(proches.map((p) => p.id))].slice(0, VALEURS_MAX * 5);
  const releveLe = await dernierReleve(db);
  if (!ids.length) return { articles: [], releveLe };
  const { where, valeurs } = conditions(f);
  const [r] = await db.batch<LigneArticle>([
    db
      .prepare(`SELECT ${COLONNES_LISTE} FROM articles a WHERE ${where} AND a.id IN (${marques(ids.length)})`)
      .bind(...valeurs, ...ids),
  ]);
  const parId = new Map((r.results ?? []).map((l) => [l.id, versListe(l)]));
  const score = new Map(proches.map((p) => [p.id, p.score]));
  return {
    articles: ids.flatMap((id) => {
      const a = parId.get(id);
      return a ? [{ ...a, score: Math.round((score.get(id) ?? 0) * 1000) / 1000 }] : [];
    }),
    releveLe,
  };
}

/**
 * Requête légère pour REW (outil chercher_articles) : quelques articles en ligne qui respectent les filtres,
 * sans les comptes par filtre. Ordre : le mot cherché dans le nom d'abord, puis marques alternées.
 */
export async function articlesPourRew(
  db: D1Base,
  f: Filtres,
  limite = 8,
): Promise<ArticleListe[]> {
  const { where, valeurs } = conditions(f);
  const o = ordre({ ...f, tri: "pertinence" });
  const r = await db
    .prepare(
      `SELECT ${COLONNES_LISTE} FROM articles a WHERE ${where} ORDER BY ${o.sql} LIMIT ?`,
    )
    .bind(...valeurs, ...o.valeurs, limite)
    .all<LigneArticle>();
  return (r.results ?? []).map(versListe);
}

/** Vecteur de photo reçu du navigateur : exactement DIMENSIONS_VISUEL nombres finis dans [-1, 1], sinon null */
export function vecteurPropre(v: unknown): number[] | null {
  return Array.isArray(v) &&
    v.length === DIMENSIONS_VISUEL &&
    v.every((x) => typeof x === "number" && Number.isFinite(x) && Math.abs(x) <= 1)
    ? (v as number[])
    : null;
}

/** Index Vectorize de la recherche visuelle (type minimal, sans @cloudflare/workers-types) */
export type IndexVisuel = {
  query: (
    vecteur: number[],
    options: { topK: number; returnMetadata: "all" | "none" | "indexed" },
  ) => Promise<{
    matches: { id: string; score: number; metadata?: Record<string, unknown> }[];
  }>;
};

/** Les 50 articles les plus proches d'un vecteur (Vectorize), filtrés et vérifiés par D1, dans l'ordre de proximité */
export async function chercherParPhoto(
  db: D1Base,
  index: IndexVisuel,
  vecteur: number[],
  f: Filtres,
): Promise<ReponseVisuel> {
  // 50 = maximum de Vectorize quand on demande les métadonnées (l'id complet de l'article y est rangé)
  const { matches } = await index.query(vecteur, { topK: 50, returnMetadata: "all" });
  const proches = matches.flatMap((m) =>
    typeof m.metadata?.a === "string" ? [{ id: m.metadata.a, score: m.score }] : [],
  );
  return articlesParProximite(db, proches, f);
}

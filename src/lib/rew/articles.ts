// REW × catalogue : l'outil chercher_articles.
// REW ne lit jamais la base lui-même : après l'analyse, le code traduit les contraintes comprises (type de pièce,
// couleurs, genre, budget, exclusions) en filtres du catalogue D1 et, quand une photo est jointe, demande à Vectorize
// les pièces visuellement proches (le navigateur envoie seulement le vecteur de la photo). Le modèle choisit ensuite
// parmi ces articles, jamais en dehors.
import { lienArticle } from "../liens";
import type { ArticleListe } from "../catalogue/types";
import type { ArticleRew, ContraintesRew } from "./types";

/** Ce que REW demande au catalogue */
export type DemandeArticles = {
  categories: string[];
  couleurs: string[];
  genre: string[];
  prixMin: number | null;
  prixMax: number | null;
  /** Une photo est jointe : chercher par proximité visuelle si son vecteur est disponible */
  photo: boolean;
};

/** Réponse de l'outil : articles en ligne, dans l'ordre de pertinence (ou de proximité visuelle) */
export type ResultatArticles = {
  articles: ArticleListe[];
  parPhoto: boolean;
};

/** Implémenté par la Pages Function (D1 + Vectorize), injecté dans repondre() */
export type ChercherArticles = (
  d: DemandeArticles,
) => Promise<ResultatArticles>;

/** Types de pièce de REW → catégories du catalogue */
const CATEGORIES: Record<string, string[]> = {
  top: ["t-shirt"],
  chemise: ["chemise", "maille", "sweat"],
  bas: ["pantalon", "jean", "short", "jupe"],
  veste: ["veste", "manteau", "costume"],
  chaussures: ["chaussures", "sneakers", "bottes"],
  accessoire: ["sac", "casquette / bonnet", "lunettes", "bijoux", "accessoire"],
};

/** Couleurs dites librement (fr / en) → familles de couleur du catalogue */
const COULEURS: [string, string[]][] = [
  ["noir", ["noir", "black", "anthracite", "charbon", "charcoal"]],
  ["blanc", ["blanc", "white"]],
  [
    "écru / crème",
    ["ecru", "creme", "cream", "off white", "off-white", "ivoire", "ivory"],
  ],
  ["gris", ["gris", "grey", "gray"]],
  ["beige / sable", ["beige", "sable", "sand", "taupe", "stone"]],
  ["marron", ["marron", "brun", "brown", "chocolat", "chocolate"]],
  ["camel", ["camel", "cognac", "caramel", "tan"]],
  ["kaki / olive", ["kaki", "khaki", "olive"]],
  ["vert", ["vert", "green", "sapin", "forest"]],
  ["bleu marine", ["marine", "navy"]],
  ["bleu", ["bleu", "blue", "indigo", "denim", "ciel"]],
  ["bordeaux", ["bordeaux", "burgundy", "lie de vin"]],
  ["rouge", ["rouge", "red"]],
  ["rose", ["rose", "pink"]],
  ["orange", ["orange", "rouille", "rust"]],
  ["jaune", ["jaune", "yellow", "moutarde", "mustard"]],
  ["violet", ["violet", "purple", "lilas", "lavande"]],
];

const plat = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

export function famillesCouleur(couleurs: string[]): string[] {
  const dites = couleurs.map(plat);
  return COULEURS.filter(([, mots]) =>
    dites.some((d) => mots.some((m) => d.includes(m))),
  ).map(([famille]) => famille);
}

/** Les contraintes comprises par REW → la demande au catalogue (null quand il n'y a rien à chercher) */
export function demandeArticles(
  k: ContraintesRew,
  photo: boolean,
): DemandeArticles | null {
  const categories = CATEGORIES[k.categorie] ?? [];
  const couleurs = famillesCouleur(k.couleurs);
  if (!photo && !categories.length && !couleurs.length && !k.budget.max)
    return null;
  return {
    categories,
    couleurs,
    // « homme » ou « femme » : le catalogue y ajoute lui-même les pièces mixtes
    genre: k.genre === "homme" || k.genre === "femme" ? [k.genre] : [],
    prixMin: k.budget.min || null,
    prixMax: k.budget.max || null,
    photo,
  };
}

/** Écarte les articles qui tombent sous une exclusion (« pas de noir », « pas Nike ») */
export function sansExclusions(articles: ArticleListe[], exclusions: string[]) {
  if (!exclusions.length) return articles;
  const familles = new Set(famillesCouleur(exclusions));
  const mots = exclusions.map(plat).filter((x) => x.length >= 3);
  return articles.filter(
    (a) =>
      !a.couleurs.some((c) => familles.has(c)) &&
      !mots.some((m) => plat(a.marque).includes(m) || plat(a.nom).includes(m)),
  );
}

/** Ligne donnée au modèle pour qu'il choisisse */
export const resumeArticle = (a: ArticleListe) =>
  `id ${a.id} | ${a.marque} — ${a.nom}${a.couleurs.length ? `, ${a.couleurs.join(" / ")}` : ""}${a.prixEUR ? `, ${Math.round(a.prixEUR)} €` : ""} (${a.categorie}${a.genre ? `, ${a.genre}` : ""})`;

/** Carte affichée : données reprises du catalogue, jamais du modèle */
export const carteArticle = (
  a: ArticleListe,
  raison: string,
  procheDeLaPhoto: boolean,
): ArticleRew => ({
  id: a.id,
  marque: a.marque,
  ficheMarque: a.ficheMarque,
  nom: a.nom,
  categorie: a.categorie,
  couleurs: a.couleurs,
  prixEUR: a.prixEUR,
  releveLe: a.releveLe,
  miniature: a.miniature,
  image: a.image,
  fiche: lienArticle(a.id),
  ...(procheDeLaPhoto ? { procheDeLaPhoto } : {}),
  raison,
});

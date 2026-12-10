// Types partagés entre l'API du catalogue (functions/api/articles*) et le site.

/** Une carte d'article dans une liste de résultats */
export type ArticleListe = {
  id: string;
  brandId: number;
  marque: string;
  /** Fiche R° de la marque sur rework° */
  ficheMarque: string;
  nom: string;
  url: string;
  categorie: string;
  genre: string | null;
  prix: number | null;
  devise: string | null;
  prixEUR: number | null;
  /** Familles de couleur (« noir », « bleu marine »…) */
  couleurs: string[];
  dispo: boolean;
  image: string | null;
  miniature: string | null;
  releveLe: string | null;
};

/** Fiche complète d'un article */
export type ArticleFiche = ArticleListe & {
  description: string | null;
  images: string[];
  couleursDetail: { nom: string | null; famille: string | null }[];
  tailles: { label: string; normalisee: string; dispo: boolean }[];
  matieres: string[];
  retire: boolean;
  ajouteLe: string | null;
};

export const DIMENSIONS_CATALOGUE = [
  "categorie",
  "genre",
  "couleur",
  "taille",
  "matiere",
  "marque",
] as const;
export type DimensionCatalogue = (typeof DIMENSIONS_CATALOGUE)[number];

/** Nombre d'articles par valeur de filtre */
export type Facettes = Record<DimensionCatalogue, Record<string, number>>;

export type ReponseArticles = {
  total: number;
  page: number;
  parPage: number;
  articles: ArticleListe[];
  /** Comptes par valeur, chacun calculé avec les AUTRES filtres actifs */
  facettes: Facettes;
  prix: { min: number | null; max: number | null };
  releveLe: string | null;
};

export type ReponseFacettes = {
  total: number;
  facettes: Facettes;
  prix: { min: number | null; max: number | null };
  releveLe: string | null;
};

export const TRIS_CATALOGUE = [
  "pertinence",
  "prix",
  "prix-desc",
  "nouveau",
] as const;
export type TriCatalogue = (typeof TRIS_CATALOGUE)[number];

/** Recherche visuelle : vecteur MobileCLIP de la photo du visiteur, projeté dans l'espace de l'index */
export const DIMENSIONS_VISUEL = 192;

export type ReponseVisuel = {
  /** Du plus proche au moins proche ; score = similarité cosinus (1 = identique) */
  articles: (ArticleListe & { score: number })[];
  releveLe: string | null;
};

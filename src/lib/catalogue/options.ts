// Valeurs affichées par la page Catalogue : familles de couleur et leur pastille, catégories, genres, tranches de prix,
// regroupement des tailles. Les valeurs elles-mêmes viennent de la normalisation (scripts/catalogue/lib/normes.mjs).
import type { OptionTiroir } from "../../components/TiroirFiltres";

export const CATEGORIES = [
  "t-shirt",
  "chemise",
  "maille",
  "sweat",
  "veste",
  "manteau",
  "pantalon",
  "jean",
  "short",
  "jupe",
  "robe",
  "costume",
  "chaussures",
  "sneakers",
  "bottes",
  "sac",
  "casquette / bonnet",
  "lunettes",
  "bijoux",
  "accessoire",
  "lifestyle",
  "autre",
];

/** Libellé lisible d'une catégorie : « t-shirt » → « T-shirts », « casquette / bonnet » → « Casquettes et bonnets » */
const PLURIELS: Record<string, string> = {
  "t-shirt": "T-shirts",
  chemise: "Chemises",
  maille: "Maille",
  sweat: "Sweats",
  veste: "Vestes",
  manteau: "Manteaux",
  pantalon: "Pantalons",
  jean: "Jeans",
  short: "Shorts",
  jupe: "Jupes",
  robe: "Robes",
  costume: "Costumes",
  chaussures: "Chaussures",
  sneakers: "Sneakers",
  bottes: "Bottes",
  sac: "Sacs",
  "casquette / bonnet": "Casquettes et bonnets",
  lunettes: "Lunettes",
  bijoux: "Bijoux",
  accessoire: "Accessoires",
  lifestyle: "Lifestyle",
  autre: "Autres",
};
export const libelleCategorie = (c: string) => PLURIELS[c] ?? c;

/** Familles de couleur et leur pastille */
export const COULEURS: OptionTiroir[] = [
  { id: "noir", label: "Noir", teinte: "#151515" },
  { id: "blanc", label: "Blanc", teinte: "#ffffff" },
  { id: "écru / crème", label: "Écru / crème", teinte: "#efe6d2" },
  { id: "gris", label: "Gris", teinte: "#9a9a96" },
  { id: "beige / sable", label: "Beige / sable", teinte: "#d6c3a0" },
  { id: "marron", label: "Marron", teinte: "#6b4a32" },
  { id: "camel", label: "Camel", teinte: "#b98a52" },
  { id: "kaki / olive", label: "Kaki / olive", teinte: "#6f6b3e" },
  { id: "vert", label: "Vert", teinte: "#3f8a4f" },
  { id: "bleu marine", label: "Bleu marine", teinte: "#1f2a4a" },
  { id: "bleu", label: "Bleu", teinte: "#2f5fb3" },
  { id: "bordeaux", label: "Bordeaux", teinte: "#6d1f2c" },
  { id: "rouge", label: "Rouge", teinte: "#c8322b" },
  { id: "rose", label: "Rose", teinte: "#e79bb4" },
  { id: "orange", label: "Orange", teinte: "#e7792b" },
  { id: "jaune", label: "Jaune", teinte: "#e9c536" },
  { id: "violet", label: "Violet", teinte: "#7a4bb0" },
  {
    id: "multicolore",
    label: "Multicolore",
    teinte: "conic-gradient(#c8322b,#e9c536,#3f8a4f,#2f5fb3,#7a4bb0,#c8322b)",
  },
  {
    id: "métal",
    label: "Métal",
    teinte: "linear-gradient(135deg,#8d8d8d,#e8e8e8,#8d8d8d)",
  },
];

export const GENRES: OptionTiroir[] = [
  { id: "femme", label: "Femme" },
  { id: "homme", label: "Homme" },
  { id: "mixte", label: "Mixte" },
  { id: "enfant", label: "Enfant" },
];

export const PRIX: OptionTiroir[] = [
  { id: "0-100", label: "Moins de 100 €" },
  { id: "100-250", label: "100 à 250 €" },
  { id: "250-500", label: "250 à 500 €" },
  { id: "500-1000", label: "500 à 1 000 €" },
  { id: "1000+", label: "Plus de 1 000 €" },
];

export const DISPO: OptionTiroir[] = [
  { id: "1", label: "Disponible au dernier relevé" },
];

/** Tranches de prix choisies → bornes couvrant toutes les tranches */
export function bornesPrix(tranches: string[]) {
  if (!tranches.length) return {};
  const b = tranches.map((t) => {
    const [min, max] = t.replace("+", "-").split("-");
    return { min: Number(min) || 0, max: max ? Number(max) : Infinity };
  });
  const min = Math.min(...b.map((x) => x.min));
  const max = Math.max(...b.map((x) => x.max));
  return {
    prixMin: min > 0 ? min : undefined,
    prixMax: Number.isFinite(max) ? max : undefined,
  };
}

const nombre = (t: string) => parseFloat(t.replace(/^(EU|W)\s*/, "")) || 0;
const LETTRES = ["XXS", "XS", "S", "M", "L", "XL", "XXL", "XXXL", "TU"];

/** Tailles présentes, regroupées : lettres, jean, numériques et EU, enfant, autres */
export function groupesTailles(presentes: string[]) {
  const lettres = LETTRES.filter((t) => presentes.includes(t));
  const jean = presentes
    .filter((t) => /^W\d/.test(t))
    .sort((a, b) => nombre(a) - nombre(b));
  const eu = presentes
    .filter((t) => /^(EU )?\d+([.,]5)?$/.test(t))
    .sort((a, b) => nombre(a) - nombre(b));
  const enfant = presentes
    .filter((t) => /ans|mois/.test(t))
    .sort((a, b) => nombre(a) - nombre(b));
  const vus = new Set([...lettres, ...jean, ...eu, ...enfant]);
  const autres = presentes
    .filter((t) => !vus.has(t))
    .sort((a, b) => a.localeCompare(b, "fr"));
  const opt = (l: string[]) => l.map((t) => ({ id: t, label: t }));
  return [
    { titre: "Lettres", options: opt(lettres) },
    { titre: "Jean", options: opt(jean) },
    { titre: "Numériques et EU", options: opt(eu) },
    { titre: "Enfant", options: opt(enfant) },
    { titre: "Autres", options: opt(autres) },
  ].filter((g) => g.options.length);
}

export const EUROS = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});

/** « 2026-12-09 » → « 09/12 » */
export const dateCourte = (d: string | null) =>
  d ? `${d.slice(8, 10)}/${d.slice(5, 7)}` : "";
/** « 2026-12-09 » → « 9 décembre 2026 » */
export const dateLongue = (d: string | null) =>
  d
    ? new Date(`${d.slice(0, 10)}T12:00:00`).toLocaleDateString("fr-FR", {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : "";

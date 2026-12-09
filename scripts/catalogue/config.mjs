// Réglages manuels du catalogue, marque par marque (id de brands.json), quand la source ne dit pas tout.

/** Devise des prix quand la boutique ne la publie pas (meta.json absent, pas de Shopify.currency).
 *  À vérifier sur le site de la marque avant d'ajouter une ligne. */
export const DEVISE_MANUELLE = {
  18: "USD", // Needles — boutique Nepenthes New York (nepenthesny.com), prix en dollars
  59: "USD", // Engineered Garments — même boutique
  // Neighborhood : meta.json annonce JPY, mais products.json est en dollars (t-shirt à 200, articles à 5,95). À confirmer.
  54: "USD",
};

/** Genre par défaut quand ni le nom, ni les tags, ni le fil d'Ariane ne le disent (sinon « mixte »).
 *  Ne remplir qu'après vérification sur le site de la marque. */
export const GENRE_PAR_DEFAUT = {};

/** Marques couvertes techniquement mais écartées du catalogue, avec la raison. */
export const MARQUES_ECARTEES = {
  5: "Salomon : protection anti-bot PerimeterX déclenchée après 12 pages produit → non couverte (règle : on ne contourne pas)",
  338: "Bottega Veneta : le site renvoie 403 après 173 pages produit → non couverte (règle : on ne contourne pas)",
  378: "onlineceramics.com est une galerie de céramique britannique, pas la marque de vêtements Online Ceramics (Los Angeles) : URL de brands.json à corriger",
};

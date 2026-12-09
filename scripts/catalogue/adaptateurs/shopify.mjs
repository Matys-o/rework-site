// Adaptateur Shopify : /products.json public (pagination 250 par page), sans parser de HTML.
// Les prix de products.json sont dans la devise de base de la boutique (meta.json), pas dans la devise
// géolocalisée affichée sur le site : on lit donc la devise dans meta.json.
import { obtenir, obtenirJSONSiPermis } from "../lib/http.mjs";
import { DEVISE_MANUELLE } from "../config.mjs";

const RE_TAILLE = /size|taille|サイズ|größe|grösse|maat|talla|taglia|storlek|størrelse/i;
const RE_COULEUR = /colou?r|couleur|カラー|色|farbe|kleur|colore|färg|farve/i;

/**
 * @param {object} audit  entrée de data/catalogue/audit.json
 * @param {object} marque entrée de brands.json
 * @returns {Promise<{devise:string, produits:object[], pages:number, erreurs:string[]}>}
 */
export async function extraire(audit, marque, { log = () => {} } = {}) {
  const origine = new URL(audit.urlFinale).origin;
  const erreurs = [];
  const meta = await obtenirJSONSiPermis(origine + "/meta.json");
  // Devise de base : meta.json, sinon Shopify.currency de l'accueil s'il n'est pas converti (rate = 1),
  // sinon réglage manuel (config.mjs). Jamais d'euro supposé par défaut.
  // Le réglage manuel passe en premier : certaines boutiques déclarent une devise dans meta.json qui n'est pas celle des prix.
  let devise = DEVISE_MANUELLE[marque.id] ?? meta.json?.currency ?? null;
  if (!devise) {
    const accueil = await obtenir(origine + "/", { accept: "text/html" });
    const m = accueil.corps?.match(/Shopify\.currency\s*=\s*\{[^}]*"active"\s*:\s*"([A-Z]{3})"[^}]*"rate"\s*:\s*"([\d.]+)"/);
    if (m && Number(m[2]) === 1) devise = m[1];
  }
  if (!devise) { erreurs.push("devise inconnue : ajouter la marque dans DEVISE_MANUELLE (config.mjs)"); return { devise: null, produits: [], pages: 0, erreurs }; }

  // Boutique multimarque partagée (Nepenthes : Needles, Engineered Garments) : filtre sur le champ vendor.
  const filtreVendeur = audit.partageAvec?.length ? vendeurDe(marque.name) : null;

  const lire = async (endpoint) => {
    const produits = [];
    let page = 1;
    for (; page <= 200; page++) {
      const r = await obtenirJSONSiPermis(`${origine}${endpoint}?limit=250&page=${page}`);
      if (r.refuseParRobots) { erreurs.push("robots.txt interdit " + endpoint); break; }
      if (!Array.isArray(r.json?.products)) { if (page === 1) erreurs.push(`HTTP ${r.statut} ${r.erreur ?? ""}`.trim()); break; }
      const lot = r.json.products;
      for (const p of lot) {
        if (filtreVendeur && !filtreVendeur.test(p.vendor ?? "")) continue;
        produits.push(convertir(p, origine, devise));
      }
      log(`${endpoint} page ${page} : ${lot.length} produits (${produits.length} gardés)`);
      if (lot.length < 250) break;
    }
    return { produits, page };
  };

  let { produits, page } = await lire(audit.endpoint);
  // Certaines boutiques (Lemaire : 495 sur 1 040) ne listent qu'une partie du catalogue dans /products.json ;
  // /collections/all/products.json, tout aussi public, renvoie alors le reste. On garde la lecture la plus complète.
  const annonces = meta.json?.published_products_count;
  if (!filtreVendeur && annonces && produits.length < annonces * 0.9 && audit.endpoint === "/products.json") {
    const autre = await lire("/collections/all/products.json");
    if (autre.produits.length > produits.length) {
      log(`/collections/all : ${autre.produits.length} produits contre ${produits.length}`);
      ({ produits, page } = autre);
    }
  }
  return { devise, produits, pages: page, erreurs };
}

const vendeurDe = (nom) => new RegExp(nom.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");

function convertir(p, origine, devise) {
  const opts = (p.options ?? []).map((o, i) => ({ nom: o.name, cle: `option${o.position ?? i + 1}` }));
  const optTaille = opts.find((o) => RE_TAILLE.test(o.nom));
  const optCouleur = opts.find((o) => RE_COULEUR.test(o.nom));
  const imageParId = new Map((p.images ?? []).map((im) => [im.id, im.src]));
  const imageParVariante = new Map();
  for (const im of p.images ?? []) for (const v of im.variant_ids ?? []) imageParVariante.set(v, im.src);

  return {
    source: "shopify",
    handle: p.handle,
    nom: p.title,
    descriptionHtml: p.body_html ?? "",
    url: `${origine}/products/${p.handle}`,
    type: p.product_type ?? "",
    tags: Array.isArray(p.tags) ? p.tags : String(p.tags ?? "").split(",").map((t) => t.trim()).filter(Boolean),
    fil: [],
    vendeur: p.vendor ?? "",
    devise,
    images: (p.images ?? []).map((im) => im.src),
    publieLe: p.published_at ?? p.created_at ?? null,
    modifieLe: p.updated_at ?? null,
    variantes: (p.variants ?? []).map((v) => ({
      taille: optTaille ? v[optTaille.cle] : null,
      couleur: optCouleur ? v[optCouleur.cle] : null,
      prix: Number(v.price),
      prixBarre: v.compare_at_price && Number(v.compare_at_price) > Number(v.price) ? Number(v.compare_at_price) : null,
      dispo: v.available !== false,
      image: v.featured_image?.src ?? imageParVariante.get(v.id) ?? (v.image_id ? imageParId.get(v.image_id) : null) ?? null,
    })),
  };
}

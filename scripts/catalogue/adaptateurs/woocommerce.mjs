// Adaptateur WooCommerce : Store API publique (/wp-json/wc/store/v1/products), 100 produits par page.
import { obtenirJSONSiPermis } from "../lib/http.mjs";

const RE_TAILLE = /size|taille/i;
const RE_COULEUR = /colou?r|couleur/i;

export async function extraire(audit, marque, { log = () => {} } = {}) {
  const origine = new URL(audit.urlFinale).origin;
  const produits = [], erreurs = [];
  let devise = audit.devise ?? "EUR";
  let page = 1;
  for (; page <= 100; page++) {
    const r = await obtenirJSONSiPermis(`${origine}${audit.endpoint}?per_page=100&page=${page}`);
    if (!Array.isArray(r.json)) { if (page === 1) erreurs.push(`HTTP ${r.statut}`); break; }
    for (const p of r.json) {
      const unite = 10 ** (p.prices?.currency_minor_unit ?? 2);
      devise = p.prices?.currency_code ?? devise;
      const prix = Number(p.prices?.price) / unite;
      const regulier = Number(p.prices?.regular_price) / unite;
      const tailles = (p.attributes ?? []).find((a) => RE_TAILLE.test(a.name))?.terms?.map((t) => t.name) ?? [];
      const couleurs = (p.attributes ?? []).find((a) => RE_COULEUR.test(a.name))?.terms?.map((t) => t.name) ?? [];
      // La Store API ne détaille pas le stock par variante : toutes les tailles héritent du stock du produit.
      const combos = (tailles.length ? tailles : [null]).flatMap((t) => (couleurs.length ? couleurs : [null]).map((c) => [t, c]));
      produits.push({
        source: "woocommerce",
        handle: p.slug,
        nom: decoder(p.name),
        descriptionHtml: p.description || p.short_description || "",
        url: p.permalink,
        type: (p.categories ?? []).map((c) => decoder(c.name)).join(" / "),
        tags: (p.tags ?? []).map((t) => decoder(t.name)),
        fil: (p.categories ?? []).map((c) => decoder(c.name)),
        vendeur: marque.name,
        devise,
        images: (p.images ?? []).map((im) => im.src),
        publieLe: null,
        modifieLe: null,
        dispoTaillesInconnue: true,
        variantes: combos.map(([taille, couleur]) => ({ taille, couleur, prix, prixBarre: regulier > prix ? regulier : null, dispo: !!p.is_in_stock, image: null })),
      });
    }
    log(`page ${page} : ${r.json.length} produits`);
    if (r.json.length < 100) break;
  }
  return { devise, produits, pages: page, erreurs };
}

const decoder = (s = "") => s.replace(/&amp;/g, "&").replace(/&#8217;|&rsquo;/g, "'").replace(/&#8211;/g, "–").replace(/&quot;/g, '"').replace(/&#0?39;/g, "'");

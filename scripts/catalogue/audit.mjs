// Phase 1 — audit de faisabilité du catalogue, marque par marque (aucun scraping massif).
// Pour chaque marque mode de src/data/brands.json : plateforme, méthode d'extraction possible,
// nombre estimé de produits, devise servie, robots.txt, mention d'interdiction dans les CGU, statut.
//
// Usage :
//   node scripts/catalogue/audit.mjs                 (reprend là où il s'était arrêté)
//   node scripts/catalogue/audit.mjs --force         (refait tout ; le cache HTTP 24 h reste utilisé)
//   node scripts/catalogue/audit.mjs --marque=39,40  (seulement ces ids)
//   node scripts/catalogue/audit.mjs --sans-cache    (ignore le cache HTTP)
//   node scripts/catalogue/audit.mjs --tableau       (réaffiche le tableau sans rien relancer)
// Sortie : data/catalogue/audit.json
import fs from "node:fs/promises";
import path from "node:path";
import { RACINE, obtenir, obtenirSiPermis, obtenirJSONSiPermis, robotsDe, permis, pool, regler, hotesBloques } from "./lib/http.mjs";

const SORTIE = path.join(RACINE, "data/catalogue/audit.json");
const args = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v] = a.replace(/^--/, "").split("="); return [k, v ?? true]; }));
if (args["sans-cache"]) regler({ ttl: 0 });

const MARQUES = JSON.parse(await fs.readFile(path.join(RACINE, "src/data/brands.json"), "utf8")).filter((m) => m.type === "fashion");
const ancien = await fs.readFile(SORTIE, "utf8").then(JSON.parse).catch(() => null);
const resultats = new Map((ancien?.marques ?? []).map((m) => [m.id, m]));

// ─── Outils HTML ─────────────────────────────────────────────────────────────
const texteBrut = (html) => html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;|&#160;/g, " ").replace(/&amp;/g, "&").replace(/&#39;|&rsquo;/g, "'").replace(/\s+/g, " ");

function plateformeDe(html, entetes) {
  const h = html.slice(0, 400000);
  if (entetes["x-shopid"] || /cdn\.shopify\.com|Shopify\.theme|shopify-section/i.test(h)) return "Shopify";
  if (/demandware|\/on\/demandware\.store|dwanalytics|sfcc/i.test(h)) return "Salesforce Commerce Cloud";
  if (/woocommerce|wc-block|wc-ajax/i.test(h)) return "WooCommerce";
  if (/Magento|mage\/cookies|x-magento|static\/version\d+/i.test(h)) return "Magento / Adobe Commerce";
  if (/cdn11\.bigcommerce|bigcommerce/i.test(h)) return "BigCommerce";
  if (/prestashop/i.test(h)) return "PrestaShop";
  if (/centra|centra\.io/i.test(h) && /checkout/i.test(h)) return "Centra";
  if (/static\.squarespace|squarespace/i.test(h)) return "Squarespace";
  if (/wixstatic|wix\.com/i.test(h)) return "Wix";
  if (/shopware/i.test(h)) return "Shopware";
  if (/sfra|salesforce/i.test(h)) return "Salesforce";
  if (/storefront-api|hydrogen/i.test(h)) return "Shopify (headless)";
  if (/__NEXT_DATA__|_next\/static/i.test(h)) return "Next.js (sur mesure)";
  if (/wp-content/i.test(h)) return "WordPress";
  return "inconnue";
}

function hreflangs(html) {
  const out = [];
  for (const m of html.matchAll(/<link[^>]+rel=["']alternate["'][^>]*>/gi)) {
    const lang = m[0].match(/hreflang=["']([^"']+)["']/i)?.[1];
    const href = m[0].match(/href=["']([^"']+)["']/i)?.[1];
    if (lang && href) out.push({ lang: lang.toLowerCase(), href });
  }
  return out;
}

const deviseShopify = (html) => html.match(/Shopify\.currency\s*=\s*\{[^}]*"active"\s*:\s*"([A-Z]{3})"/)?.[1] ?? null;
const paysShopify = (html) => html.match(/Shopify\.country\s*=\s*"([A-Z]{2})"/)?.[1] ?? null;

function jsonLd(html) {
  const blocs = [];
  for (const m of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try { blocs.push(JSON.parse(m[1].trim().replace(/[\u0000-\u001f]+/g, " "))); } catch {}
  }
  const produits = [];
  const parcourir = (n) => {
    if (!n || typeof n !== "object") return;
    if (Array.isArray(n)) return n.forEach(parcourir);
    const t = [].concat(n["@type"] ?? []);
    if (t.some((x) => /^(Product|ProductGroup|IndividualProduct|ProductModel)$/i.test(x))) produits.push(n);
    if (n["@graph"]) parcourir(n["@graph"]);
  };
  blocs.forEach(parcourir);
  return produits;
}

function evaluerJsonLd(p) {
  const offres = [].concat(p.offers ?? []).flatMap((o) => (o?.offers ? [].concat(o.offers) : [o])).filter(Boolean);
  const variantes = [].concat(p.hasVariant ?? []);
  const o0 = offres[0] ?? [].concat(variantes[0]?.offers ?? [])[0] ?? {};
  return {
    nom: !!p.name,
    prix: o0.price != null || o0.lowPrice != null || o0.priceSpecification != null,
    devise: o0.priceCurrency ?? null,
    image: !!p.image,
    dispo: !!(o0.availability),
    variantes: variantes.length || offres.length,
    taille: !!(p.size || variantes.some((v) => v.size) || p.variesBy && JSON.stringify(p.variesBy).includes("size")),
    couleur: !!(p.color || variantes.some((v) => v.color)),
    description: !!p.description,
  };
}

const locs = (xml) => [...xml.matchAll(/<loc>\s*(?:<!\[CDATA\[)?([^<\]]+?)(?:\]\]>)?\s*<\/loc>/gi)].map((m) => m[1].trim().replace(/&amp;/g, "&"));

// ─── CGU : on cherche une clause visant l'extraction automatisée ─────────────
// Termes qui visent l'extraction automatisée. « moyens automatisés » seul est exclu : en français, il apparaît
// surtout dans les politiques de données personnelles (faux positifs Bottega Veneta, Balenciaga) ; idem « automated tools »
// dans les déclarations d'accessibilité (Barbour). On exige donc un verbe d'accès / de collecte à côté.
const MOTS_CGU = /\b(scrap\w*|crawl\w*|spider\w*|data[- ]mining|robots?,? spiders?|aspirat\w*|robots? d'indexation|extraction (?:automatis\w*|syst[ée]matique)|(?:automated|automatic) (?:means|systems?|devices?|software|tools?) (?:to |in order to )?(?:access|collect|extract|copy|monitor|gather)\w*|(?:moyens?|outils?|logiciels?) automatis\w* (?:pour|afin d')\s?(?:acc[ée]der|collecter|extraire|copier)\w*)/i;
async function verifierCGU(origine, html, estShopify) {
  const candidats = [];
  if (estShopify) candidats.push(origine + "/policies/terms-of-service");
  for (const m of html.matchAll(/<a[^>]+href=["']([^"'#]+)["'][^>]*>([\s\S]{0,120}?)<\/a>/gi)) {
    const href = m[1], texte = texteBrut(m[2]).toLowerCase();
    if (/(terms|conditions|cgu|cgv|legal|mentions-legales|terms-of-use|terms-of-service)/i.test(href) || /(conditions g[ée]n[ée]rales|terms (of|&) (use|service)|cgu|cgv|terms and conditions)/i.test(texte)) {
      try { candidats.push(new URL(href, origine).href); } catch {}
    }
  }
  const vus = new Set();
  for (const url of candidats) {
    if (vus.has(url) || vus.size >= 2) continue;
    vus.add(url);
    if (new URL(url).origin !== origine) continue;
    const r = await obtenirSiPermis(url, { accept: "text/html" });
    if (r.statut !== 200) continue;
    const texte = texteBrut(r.corps);
    if (texte.length < 500) continue;
    const m = texte.match(MOTS_CGU);
    if (!m) return { url, mentionAutomatisation: false };
    const i = m.index;
    return { url, mentionAutomatisation: true, extrait: "…" + texte.slice(Math.max(0, i - 160), i + 120).trim() + "…" };
  }
  return { url: null, mentionAutomatisation: null, note: "CGU non trouvées automatiquement — à vérifier à la main" };
}

// ─── Méthode 1 : Shopify ─────────────────────────────────────────────────────
async function essayerShopify(origine, cheminMarque) {
  const collection = cheminMarque.match(/^(\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?collections\/[^/?#]+)/i)?.[1];
  const essais = [...(collection ? [collection + "/products.json"] : []), "/products.json", "/collections/all/products.json"];
  const robots = await robotsDe(origine);
  const refuses = [];
  for (const chemin of essais) {
    if (!permis(robots, chemin + "?limit=1")) { refuses.push(chemin); continue; }
    const r = await obtenirJSONSiPermis(origine + chemin + "?limit=1");
    if (r.antiBot) return { antiBot: r.antiBot };
    if (Array.isArray(r.json?.products)) {
      const p = r.json.products[0];
      return {
        endpoint: chemin,
        collection: chemin === collection + "/products.json" ? collection : null,
        echantillon: p ? {
          nom: p.title, vendeur: p.vendor, type: p.product_type,
          options: (p.options ?? []).map((o) => o.name),
          prix: p.variants?.[0]?.price, dispoConnue: p.variants?.[0]?.available !== undefined,
          images: p.images?.length ?? 0,
        } : null,
        refuses,
      };
    }
  }
  return { refuses };
}

async function compterShopify(origine, endpoint, collection) {
  if (!collection) {
    const meta = await obtenirJSONSiPermis(origine + "/meta.json");
    if (meta.json?.published_products_count != null) return { n: meta.json.published_products_count, source: "meta.json", devise: meta.json.currency ?? null, pays: meta.json.country ?? null };
    const s = await compterSitemap(origine, /sitemap_products/i);
    if (s.n) return { ...s, source: "sitemap" };
    return { n: null, source: null };
  }
  // Collection (revendeur multimarque) : on pagine, plafonné à 4 pages.
  let n = 0;
  for (let page = 1; page <= 4; page++) {
    const r = await obtenirJSONSiPermis(`${origine}${endpoint}?limit=250&page=${page}`);
    const k = r.json?.products?.length ?? 0;
    n += k;
    if (k < 250) return { n, source: "pagination collection" };
  }
  return { n, source: "pagination collection (≥, plafonné)" };
}

// ─── Méthode 2 : sitemap + JSON-LD ───────────────────────────────────────────
const MOTIF_URL_PRODUIT = /\/(products?|produits?|p|item|shop\/[^/]+\/[^/]+|[a-z-]+-p\d+)\/|\/[a-z0-9-]+-\d{5,}(\.html)?$|\.html$/i;

async function listerSitemaps(origine) {
  const robots = await robotsDe(origine);
  const declares = (robots.sitemaps ?? []).filter((s) => { try { return new URL(s).origin === origine; } catch { return false; } });
  return declares.length ? declares : [origine + "/sitemap.xml", origine + "/sitemap_index.xml"];
}

async function compterSitemap(origine, motifEnfant = /product|produit|pdp|catalog/i) {
  const estFR = (s) => /[/_-](fr|fr-fr|en-fr)([/_.-]|$)/i.test(s);
  const racines = (await listerSitemaps(origine)).sort((a, b) => estFR(b) - estFR(a));
  let urlsProduit = [], enfantsProduit = [], enfantsGeneriques = [], enfantsTotal = 0, lu = 0;
  const fileRacines = racines.slice(0, 3);
  for (let i = 0; i < fileRacines.length && i < 6; i++) {
    const s = fileRacines[i];
    if (/\.gz$/.test(s)) continue;
    const r = await obtenirSiPermis(s, { accept: "application/xml,text/xml" });
    if (r.statut !== 200 || !/<(urlset|sitemapindex)/i.test(r.corps)) continue;
    if (/<sitemapindex/i.test(r.corps)) {
      const enfants = locs(r.corps).filter((e) => !/\.gz$/.test(e));
      enfantsTotal += enfants.length;
      const prod = enfants.filter((e) => motifEnfant.test(e));
      enfantsProduit.push(...prod);
      // Index imbriqué (un seul niveau) : on suit les sous-index nommés « index ».
      for (const e of enfants.filter((e) => /index/i.test(e))) fileRacines.push(e);
      enfantsGeneriques.push(...enfants.filter((e) => !prod.includes(e) && !/categor|page|blog|image|video|store|editorial|journal|content|index/i.test(e)));
    } else {
      urlsProduit.push(...locs(r.corps).filter((u) => { try { return MOTIF_URL_PRODUIT.test(new URL(u).pathname); } catch { return false; } }));
    }
  }
  // Sitemaps aux noms neutres (sitemap_1.xml…) : on en lit 2 et on garde les URL qui ressemblent à des produits.
  if (!enfantsProduit.length && !urlsProduit.length) {
    for (const e of enfantsGeneriques.sort((a, b) => estFR(b) - estFR(a)).slice(0, 2)) {
      const r = await obtenirSiPermis(e, { accept: "application/xml,text/xml" });
      if (r.statut !== 200) continue;
      urlsProduit.push(...locs(r.corps).filter((u) => { try { return MOTIF_URL_PRODUIT.test(new URL(u).pathname); } catch { return false; } }));
    }
  }
  // Préférence pour la version FR quand plusieurs sitemaps localisés existent.
  const fr = enfantsProduit.filter((e) => /[/_-]fr([/_.-]|$)/i.test(e));
  const choisis = (fr.length ? fr : enfantsProduit);
  for (const e of choisis.slice(0, 4)) {
    const r = await obtenirSiPermis(e, { accept: "application/xml,text/xml" });
    if (r.statut !== 200) continue;
    lu++;
    urlsProduit.push(...locs(r.corps).filter((u) => !/\/collections\/?$|\/products\/?$/.test(u)));
  }
  let n = urlsProduit.length;
  if (choisis.length > lu && lu > 0) n = Math.round((n / lu) * choisis.length);
  return { n: n || null, approx: choisis.length > lu, urlsProduit, enfantsProduit: choisis.length, enfantsTotal };
}

const liensProduit = (html, origine) => [...html.matchAll(/href=["']([^"'#]+)["']/gi)]
  .map((m) => { try { return new URL(m[1].replace(/&amp;/g, "&"), origine); } catch { return null; } })
  .filter((x) => x && x.origin === origine && MOTIF_URL_PRODUIT.test(x.pathname)).map((x) => x.origin + x.pathname);

async function essayerJsonLd(origine, htmlAccueil = "") {
  const s = await compterSitemap(origine);
  const robots = await robotsDe(origine);
  // Pas de produit dans les sitemaps : on prend les liens produit de l'accueil, puis d'une page catégorie.
  if (!s.urlsProduit.length) {
    s.urlsProduit.push(...liensProduit(htmlAccueil, origine));
    if (!s.urlsProduit.length) {
      const cat = [...htmlAccueil.matchAll(/href=["']([^"'#]+)["']/gi)].map((m) => { try { return new URL(m[1], origine); } catch { return null; } })
        .find((x) => x && x.origin === origine && /\/(women|men|femme|homme|shop|collections?|new|nouveau)/i.test(x.pathname) && permis(robots, x.pathname));
      if (cat) { const r = await obtenirSiPermis(cat.href, { accept: "text/html" }); if (r.statut === 200) s.urlsProduit.push(...liensProduit(r.corps, origine)); }
    }
    s.urlsProduit = [...new Set(s.urlsProduit)];
  }
  const candidats = s.urlsProduit.filter((u) => { try { const x = new URL(u); return x.origin === origine && permis(robots, x.pathname); } catch { return false; } });
  const triés = [...candidats.filter((u) => /\/fr([/-]|$)/i.test(u)), ...candidats];
  let essais = 0;
  for (const url of triés.slice(0, 40)) {
    if (essais >= 2) break;
    essais++;
    const r = await obtenirSiPermis(url, { accept: "text/html" });
    if (r.antiBot) return { antiBot: r.antiBot, n: s.n };
    if (r.statut !== 200) continue;
    const produits = jsonLd(r.corps);
    if (produits.length) return { url, champs: evaluerJsonLd(produits[0]), n: s.n, approx: s.approx, nom: produits[0].name };
  }
  return { n: s.n, urlsTestees: essais, urlsProduit: s.urlsProduit.length };
}

// ─── Méthode 3 : WooCommerce Store API ───────────────────────────────────────
async function essayerWoo(origine) {
  for (const chemin of ["/wp-json/wc/store/v1/products", "/wp-json/wc/store/products"]) {
    const r = await obtenirJSONSiPermis(origine + chemin + "?per_page=1");
    if (Array.isArray(r.json)) return { endpoint: chemin, n: Number(r.entetes["x-wp-total"]) || null, devise: r.json[0]?.prices?.currency_code ?? null };
  }
  return null;
}

// ─── Audit d'une marque ──────────────────────────────────────────────────────
async function auditer(m) {
  const base = { id: m.id, nom: m.name, url: m.url, verifieLe: new Date().toISOString().slice(0, 10) };
  let u;
  try { u = new URL(m.url); } catch { return { ...base, statut: "pas d'e-shop", raison: "URL invalide" }; }
  if (/instagram\.com|facebook\.com|linktr\.ee/i.test(u.host)) return { ...base, hote: u.host, plateforme: "réseau social", methode: null, statut: "pas d'e-shop", raison: "l'URL de la fiche pointe vers un réseau social, pas un site marchand" };

  const robotsInit = await robotsDe(u.origin);
  if (robotsInit.antiBot) return { ...base, hote: u.host, statut: "bloqué", raison: `protection anti-bot (${robotsInit.antiBot}) dès robots.txt` };
  if (!permis(robotsInit, u.pathname)) return { ...base, hote: u.host, statut: "bloqué", raison: `robots.txt interdit ${u.pathname}${robotsInit.raison ? " (" + robotsInit.raison + ")" : ""}` };

  const accueil = await obtenir(m.url, { accept: "text/html" });
  if (accueil.antiBot) return { ...base, hote: u.host, statut: "bloqué", raison: `protection anti-bot : ${accueil.antiBot} (HTTP ${accueil.statut})` };
  if (accueil.statut !== 200) return { ...base, hote: u.host, statut: "bloqué", raison: accueil.erreur ? `site injoignable (${accueil.erreur})` : `page d'accueil HTTP ${accueil.statut}` };

  const fin = new URL(accueil.urlFinale || m.url);
  const origine = fin.origin;
  const cheminMarque = u.pathname.replace(/\/index\.html$/, "/");
  const html = accueil.corps;
  let plateforme = plateformeDe(html, accueil.entetes);
  const robots = await robotsDe(origine);
  if (robots.antiBot) return { ...base, hote: fin.host, urlFinale: fin.href, plateforme, statut: "bloqué", raison: `protection anti-bot (${robots.antiBot})` };

  const out = { ...base, hote: fin.host, urlFinale: fin.href, plateforme, robots: { agent: robots.agent ?? "*", absent: !!robots.absent, delai: robots.delai ?? null, refuses: [] } };
  if (robots.delai && robots.delai > 1) out.robots.note = `Crawl-delay ${robots.delai} s à respecter`;

  // Devise servie + version FR
  const langues = hreflangs(html);
  const altFR = langues.find((l) => /^fr-fr$|^en-fr$/.test(l.lang)) ?? langues.find((l) => /^fr(-|$)/.test(l.lang));
  out.devise = deviseShopify(html);
  out.pays = paysShopify(html);

  // 1. Shopify
  const shop = await essayerShopify(origine, cheminMarque);
  if (shop.antiBot) return { ...out, statut: "bloqué", raison: `protection anti-bot sur products.json : ${shop.antiBot}` };
  out.robots.refuses.push(...(shop.refuses ?? []));
  if (shop.endpoint) {
    out.plateforme = "Shopify";
    out.methode = "shopify";
    out.endpoint = shop.endpoint;
    out.echantillon = shop.echantillon;
    const c = await compterShopify(origine, shop.endpoint, shop.collection);
    out.produitsEstimes = c.n;
    out.estimation = c.source;
    out.devise = out.devise ?? c.devise;
    if (out.devise !== "EUR" && altFR) {
      const fr = await obtenirSiPermis(new URL(altFR.href, origine).href, { accept: "text/html" });
      const d = fr.statut === 200 ? deviseShopify(fr.corps) : null;
      if (d) out.marcheFR = { chemin: new URL(fr.urlFinale || altFR.href).pathname.replace(/\/$/, "") || "/", devise: d };
    }
    const opts = (shop.echantillon?.options ?? []).join(" ").toLowerCase();
    const aTaille = /size|taille|サイズ|größe|maat/.test(opts);
    out.statut = "ok";
    out.raison = shop.collection ? `revendeur multimarque : collection ${shop.collection}` : (aTaille || !shop.echantillon ? "products.json public" : "products.json public (échantillon sans option de taille)");
    if (shop.collection) out.statut = "partiel";
  } else {
    // 2. WooCommerce
    const woo = /WooCommerce|WordPress/.test(plateforme) ? await essayerWoo(origine) : null;
    if (woo) {
      Object.assign(out, { methode: "woocommerce", endpoint: woo.endpoint, produitsEstimes: woo.n, estimation: "x-wp-total", devise: woo.devise ?? out.devise, statut: "ok", raison: "WooCommerce Store API publique" });
    } else {
      // 3. Sitemap + JSON-LD
      const j = await essayerJsonLd(origine, html);
      if (j.antiBot) return { ...out, statut: "bloqué", raison: `protection anti-bot sur les pages produit : ${j.antiBot}`, produitsEstimes: j.n ?? null };
      if (j.champs) {
        const c = j.champs;
        out.methode = "jsonld";
        out.produitsEstimes = j.n;
        out.estimation = j.approx ? "sitemap (extrapolé)" : "sitemap";
        out.devise = out.devise ?? c.devise;
        out.echantillon = { url: j.url, nom: j.nom, champs: c };
        const complet = c.nom && c.prix && c.image;
        out.statut = complet && (c.taille || c.variantes > 1) ? "ok" : complet ? "partiel" : "partiel";
        out.raison = complet ? (c.taille || c.variantes > 1 ? "JSON-LD Product avec variantes" : "JSON-LD Product sans tailles ni variantes") : `JSON-LD incomplet (${Object.entries(c).filter(([, v]) => !v).map(([k]) => k).join(", ")})`;
      } else {
        out.methode = null;
        out.produitsEstimes = j.n ?? null;
        const boutique = /Shopify|Commerce|WooCommerce|Magento|BigCommerce|PrestaShop|Centra|Shopware|Salesforce/.test(plateforme) || j.urlsProduit > 0 || /add to (cart|bag)|ajouter au panier|panier|\bcart\b|\bbag\b/i.test(texteBrut(html).slice(0, 50000));
        if (!boutique) { out.statut = "pas d'e-shop"; out.raison = "aucun signe de boutique en ligne (site vitrine)"; }
        else { out.statut = "bloqué"; out.raison = shop.refuses?.length ? `products.json interdit par robots.txt, pas de JSON-LD exploitable` : j.urlsProduit ? `pages produit sans JSON-LD Product (${j.urlsTestees} testées)` : "boutique sans API publique ni sitemap produit exploitable"; }
      }
    }
  }

  if (out.methode) out.cgu = await verifierCGU(origine, html, out.methode === "shopify");
  // Décision du 2026-12-09 : une marque dont les CGU interdisent le scraping / les robots est exclue du catalogue.
  if (out.cgu?.mentionAutomatisation) {
    out.exclu = "CGU";
    out.statutTechnique = out.statut;
    out.statut = "bloqué";
    out.raison = "exclue : les CGU interdisent le scraping / les robots (" + out.raison + ")";
  }
  return out;
}

// ─── Affichage ───────────────────────────────────────────────────────────────
function tableau(liste) {
  const col = (s, n) => String(s ?? "—").slice(0, n).padEnd(n);
  const lignes = [`${col("R°", 4)} ${col("Marque", 22)} ${col("Plateforme", 20)} ${col("Méthode", 10)} ${col("Produits", 9)} ${col("Devise", 9)} ${col("Statut", 12)} Raison`];
  lignes.push("─".repeat(140));
  for (const r of liste) {
    const devise = r.devise ? r.devise + (r.marcheFR?.devise === "EUR" ? "→EUR" : "") : "—";
    lignes.push(`${col(r.id, 4)} ${col(r.nom, 22)} ${col(r.plateforme, 20)} ${col(r.methode, 10)} ${col(r.produitsEstimes != null ? (r.estimation?.includes("extrapolé") ? "≈" : "") + r.produitsEstimes : "—", 9)} ${col(devise, 9)} ${col(r.statut, 12)} ${(r.raison ?? "").slice(0, 70)}`);
  }
  return lignes.join("\n");
}

function synthese(liste) {
  const par = (k) => liste.reduce((a, r) => ((a[r[k] ?? "—"] = (a[r[k] ?? "—"] ?? 0) + 1), a), {});
  const couvertes = liste.filter((r) => r.statut === "ok" || r.statut === "partiel");
  const produits = couvertes.reduce((s, r) => s + (r.produitsEstimes ?? 0), 0);
  const cgu = liste.filter((r) => r.exclu === "CGU").length;
  return { total: liste.length, parStatut: par("statut"), parMethode: par("methode"), parPlateforme: par("plateforme"), couvertes: couvertes.length, tauxCouverture: Math.round((couvertes.length / liste.length) * 1000) / 10, produitsEstimes: produits, exclusCGU: cgu };
}

async function enregistrer() {
  const liste = MARQUES.map((m) => resultats.get(m.id)).filter(Boolean);
  // Hôtes partagés entre plusieurs fiches (ex. Needles / Engineered Garments chez Nepenthes)
  const parHote = new Map();
  for (const r of liste) if (r.hote) parHote.set(r.hote, [...(parHote.get(r.hote) ?? []), r.id]);
  for (const r of liste) {
    const autres = (parHote.get(r.hote) ?? []).filter((x) => x !== r.id);
    if (autres.length) r.partageAvec = autres; else delete r.partageAvec;
  }
  await fs.mkdir(path.dirname(SORTIE), { recursive: true });
  await fs.writeFile(SORTIE, JSON.stringify({ genereLe: new Date().toISOString(), userAgent: "reworkbot/1.0 (+https://rework-archive.pages.dev)", synthese: synthese(liste), marques: liste }, null, 1));
  return liste;
}

// ─── Exécution ───────────────────────────────────────────────────────────────
if (!args.tableau) {
  const ids = args.marque ? new Set(String(args.marque).split(",").map(Number)) : null;
  // --rejouer : seulement les marques bloquées par Cloudflare / 429 / délai (souvent une limite temporaire par IP,
  // partagée entre toutes les boutiques Shopify, et non un refus de la marque).
  const aRejouer = (m) => { const r = resultats.get(m.id); return r?.statut === "bloqué" && /Cloudflare|429|délai|injoignable/.test(r.raison ?? ""); };
  const aFaire = MARQUES.filter((m) => (ids ? ids.has(m.id) : args.rejouer ? aRejouer(m) : args.force || !resultats.has(m.id)));
  console.log(`Audit de ${aFaire.length} marque(s) sur ${MARQUES.length} (1 req/s max par domaine)…`);
  let fait = 0;
  await pool(aFaire, Number(args.concurrence) || 10, async (m) => {
    let r;
    try { r = await auditer(m); } catch (e) { r = { id: m.id, nom: m.name, url: m.url, statut: "bloqué", raison: "erreur du script : " + e.message }; }
    resultats.set(m.id, r);
    fait++;
    process.stdout.write(`\r  ${fait}/${aFaire.length}  ${m.name.slice(0, 30).padEnd(30)} → ${r.statut}        `);
    if (fait % 5 === 0) await enregistrer();
  });
  process.stdout.write("\n");
}
const liste = await enregistrer();
console.log("\n" + tableau(liste));
const s = synthese(liste);
console.log(`\nCouverture : ${s.couvertes}/${s.total} marques (${s.tauxCouverture} %) · ~${s.produitsEstimes.toLocaleString("fr-FR")} produits estimés`);
console.log("Statuts   :", s.parStatut);
console.log("Méthodes  :", s.parMethode);
console.log(`CGU       : ${s.exclusCGU} marques exclues (CGU interdisant le scraping / les robots)`);
if (hotesBloques.size) console.log("Anti-bot  :", [...hotesBloques.entries()].map(([h, t]) => `${h} (${t})`).join(", "));

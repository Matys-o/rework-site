// Adaptateur « données structurées » : sitemap produit + balises JSON-LD Product / ProductGroup des pages produit.
// Une page = une requête : à 1 req/s, on avance par tranches (--max-pages, 500 par défaut et par marque) et on
// reprend au passage suivant. Les pages déjà lues sont gardées dans data/catalogue/brut/<id>.json.
import { obtenirSiPermis, robotsDe, permis } from "../lib/http.mjs";

// URL de page produit : /products/…, /p/…, ou dernier segment portant une référence (chiffres, souvent un SKU en majuscules).
const MOTIF_PRODUIT = (chemin) => {
  if (/\.xml$|\/(blog|explore|journal|stories|story|editorial|magazine|pages?|collections?|categor\w*|search|account|cart|stores?|help|faq|legal|services?|world-of|discover|campaign)(\/|$)/i.test(chemin)) return false;
  const dernier = chemin.split("/").filter(Boolean).pop() ?? "";
  if (/\/(products?|produits?|p|item|t)\//i.test(chemin)) return true;
  { const sku = dernier.match(/[A-Z0-9-]{6,}(?:\.html)?$/)?.[0]; if (sku && /[A-Z]/.test(sku) && /\d/.test(sku)) return true; } // SKU (majuscules + chiffres)
  if (/-\d{5,}[a-z0-9-]*(\.html)?$/i.test(dernier)) return true;
  return /[a-z]\d{3,}|\d{3,}[a-z]/i.test(dernier) && /\.html$/i.test(dernier);
};
const MOTIF_ENFANT = /product|produit|pdp|catalog|item/i;
const locs = (xml) => [...xml.matchAll(/<loc>\s*(?:<!\[CDATA\[)?([^<\]]+?)(?:\]\]>)?\s*<\/loc>/gi)].map((m) => m[1].trim().replace(/&amp;/g, "&"));
const SEGMENT_LOCALE = /^([a-z]{2}([-_][a-z]{2})?|eur|row|int|intl|ww|global)$/i;

/** Préfixe de langue/pays de l'URL servie (« /fr/fr », « /eur/fr », « /fr-fr », « /row »…) */
export function prefixeLocale(url) {
  const segs = new URL(url).pathname.split("/").filter(Boolean);
  const garde = [];
  for (const s of segs) { if (SEGMENT_LOCALE.test(s) && garde.length < 2) garde.push(s); else break; }
  return garde.length ? "/" + garde.join("/") : "";
}

export async function urlsProduit(origine, prefixe, motCle) {
  const robots = await robotsDe(origine);
  const declares = (robots.sitemaps ?? []).filter((s) => { try { return new URL(s).origin === origine; } catch { return false; } });
  const estLocal = (s) => (prefixe && s.includes(prefixe + "/")) || /[/_-](fr|fr-fr|en-fr|eur|default-fr)([/_.-]|$)/i.test(s);
  const nonProduit = /categor|\/cms\/|cms[_-]|page|blog|image|video|store|editorial|journal|content|folder|article|stories|news/i;
  // Parcours récursif des sitemaps (index imbriqués, un sitemap par pays puis par type), 50 fichiers au plus.
  const file = (declares.length ? declares : [origine + "/sitemap.xml", origine + "/sitemap_index.xml"]).map((u) => ({ u, prio: 0 }));
  const vus = new Set();
  let urls = [];
  const pages = []; // toutes les URL de pages vues (catégories comprises), pour le repli
  const ajouterEnfants = (enfants) => {
    let e = enfants.filter((x) => !/\.gz$/.test(x));
    const locaux = e.filter(estLocal);
    if (locaux.length) e = locaux.concat(e.filter((x) => !estLocal(x) && !/[/_-][a-z]{2}[-_][a-z]{2}\//i.test(x)));
    for (const x of e) file.push({ u: x, prio: (MOTIF_ENFANT.test(x) ? 2 : 0) + (estLocal(x) ? 1 : 0) - (nonProduit.test(x) ? 3 : 0) });
    file.sort((a, b) => b.prio - a.prio);
  };
  while (file.length && vus.size < 50) {
    const { u, prio } = file.shift();
    if (vus.has(u)) continue;
    if (prio < 0 && urls.length) continue; // pages catégorie / CMS : seulement si rien d'autre
    vus.add(u);
    const r = await obtenirSiPermis(u, { accept: "application/xml,text/xml" });
    if (r.statut !== 200) continue;
    const l = locs(r.corps);
    if (/<sitemapindex/i.test(r.corps) || (l.length && l.every((x) => /\.xml(\?|$)/.test(x)))) ajouterEnfants(l);
    else { urls.push(...l); pages.push(...l); }
  }
  urls = [...new Set(urls)].filter((u) => {
    try { const x = new URL(u); return x.origin === origine && MOTIF_PRODUIT(x.pathname) && permis(robots, x.pathname); } catch { return false; }
  });
  if (prefixe) { const loc = urls.filter((u) => new URL(u).pathname.startsWith(prefixe + "/")); if (loc.length) urls = loc; }
  // Même produit dans plusieurs langues (default-en, default-fr…) : on garde une URL par référence, la française de préférence.
  const parRef = new Map();
  for (const u of urls) { const ref = new URL(u).pathname.split("/").filter(Boolean).pop(); if (!parRef.has(ref) || (estLocal(u) && !estLocal(parRef.get(ref)))) parRef.set(ref, u); }
  urls = [...parRef.values()];
  if (motCle) urls = urls.filter((u) => u.toLowerCase().includes(motCle));
  // Repli : produits absents des sitemaps (Balenciaga…) → on lit jusqu'à 25 pages catégorie et on garde leurs liens produit.
  if (!urls.length) {
    const cats = [...new Set(pages)].filter((u) => { try { const x = new URL(u); return x.origin === origine && (!prefixe || x.pathname.startsWith(prefixe + "/")) && /(femme|homme|women|men|woman|man|unisex|kids)/i.test(x.pathname) && permis(robots, x.pathname); } catch { return false; } }).slice(0, 25);
    const trouves = new Set();
    for (const c of cats) {
      const r = await obtenirSiPermis(c, { accept: "text/html" });
      if (r.statut !== 200) continue;
      for (const m of r.corps.matchAll(/href=["']([^"'#?]+)["']/gi)) {
        try { const x = new URL(m[1], origine); if (x.origin === origine && MOTIF_PRODUIT(x.pathname) && permis(robots, x.pathname) && (!motCle || x.href.toLowerCase().includes(motCle))) trouves.add(x.origin + x.pathname); } catch {}
      }
    }
    urls = [...trouves];
  }
  return urls;
}

// ─── Lecture d'une page produit ──────────────────────────────────────────────
function blocsJsonLd(html) {
  const out = [];
  for (const m of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try { out.push(JSON.parse(m[1].trim().replace(/[\u0000-\u001f]+/g, " "))); } catch {}
  }
  const plat = [];
  const parcourir = (n) => { if (!n || typeof n !== "object") return; if (Array.isArray(n)) return n.forEach(parcourir); plat.push(n); if (n["@graph"]) parcourir(n["@graph"]); };
  out.forEach(parcourir);
  return plat;
}
const aType = (n, re) => [].concat(n["@type"] ?? []).some((t) => re.test(t));
const tableau = (x) => (x == null ? [] : [].concat(x));
const imagesDe = (x) => tableau(x).map((i) => (typeof i === "string" ? i : i?.url ?? i?.contentUrl)).filter(Boolean);
const dispoDe = (a) => (a == null ? true : /InStock|LimitedAvailability|PreOrder|OnlineOnly|BackOrder/i.test(String(a)));
const decoder = (s = "") => String(s).replace(/&amp;/g, "&").replace(/&#39;|&#x27;|&rsquo;/g, "'").replace(/&quot;/g, '"').replace(/&nbsp;/g, " ");

/** Prix écrit en nombre ou en texte : 330, "330.00", "330.00 EUR" (Our Legacy), "1 234,50 €", "1,234.50" */
function montant(v) {
  if (v == null) return NaN;
  if (typeof v === "number") return v;
  let t = String(v).replace(/[\s\u00a0\u202f]/g, "").match(/\d[\d.,]*/)?.[0];
  if (!t) return NaN;
  if (t.includes(",") && t.includes(".")) t = t.lastIndexOf(",") > t.lastIndexOf(".") ? t.replace(/\./g, "").replace(",", ".") : t.replace(/,/g, "");
  else if (t.includes(",")) t = /,\d{3}$/.test(t) ? t.replace(/,/g, "") : t.replace(",", ".");
  return Number(t);
}

function offreVersVariante(o, base = {}) {
  const prix = montant(o.price ?? o.lowPrice ?? o.priceSpecification?.price ?? tableau(o.priceSpecification)[0]?.price);
  const barre = montant(tableau(o.priceSpecification).find((s) => /StrikethroughPrice|ListPrice/i.test(s.priceType ?? ""))?.price);
  return {
    taille: base.taille ?? o.size ?? o.itemOffered?.size ?? null,
    couleur: base.couleur ?? o.itemOffered?.color ?? null,
    prix,
    prixBarre: barre > prix ? barre : null,
    dispo: dispoDe(o.availability),
    image: base.image ?? null,
    devise: o.priceCurrency ?? o.priceSpecification?.priceCurrency ?? null,
  };
}

export function lirePage(html, url) {
  const blocs = blocsJsonLd(html);
  const p = blocs.find((n) => aType(n, /^ProductGroup$/i)) ?? blocs.find((n) => aType(n, /^(Product|IndividualProduct)$/i));
  if (!p) return null;
  const fil = tableau(blocs.find((n) => aType(n, /BreadcrumbList/i))?.itemListElement)
    .sort((a, b) => (a.position ?? 0) - (b.position ?? 0)).map((e) => decoder(e.name ?? e.item?.name ?? "")).filter(Boolean);
  const nomSize = (s) => (typeof s === "object" ? s?.name : s) ?? null;
  let variantes = [];
  for (const v of tableau(p.hasVariant)) {
    const base = { taille: nomSize(v.size), couleur: v.color ?? null, image: imagesDe(v.image)[0] ?? null };
    const offres = tableau(v.offers);
    variantes.push(...(offres.length ? offres.map((o) => offreVersVariante(o, base)) : [{ ...base, prix: NaN, dispo: true }]));
  }
  if (!variantes.length) {
    const offres = tableau(p.offers).flatMap((o) => (o?.offers ? tableau(o.offers) : [o])).filter(Boolean);
    variantes = offres.map((o) => offreVersVariante(o, { taille: nomSize(p.size), couleur: p.color ?? null }));
  }
  const devise = variantes.find((v) => v.devise)?.devise ?? null;
  let images = imagesDe(p.image);
  if (!images.length) { const og = html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)/i)?.[1]; if (og) images = [og]; }
  return {
    source: "jsonld",
    handle: (p.productGroupID ?? p.sku ?? new URL(url).pathname.split("/").filter(Boolean).pop() ?? "").toString().replace(/\.html$/, ""),
    nom: decoder(p.name ?? ""),
    descriptionHtml: decoder(p.description ?? ""),
    url,
    type: decoder(tableau(p.category).join(" / ")),
    tags: [],
    fil,
    vendeur: decoder(typeof p.brand === "object" ? p.brand?.name ?? "" : p.brand ?? ""),
    devise,
    images: images.map((i) => new URL(i, url).href),
    publieLe: null,
    modifieLe: null,
    couleurProduit: p.color ?? null,
    variantes: variantes.map(({ devise: _d, ...v }) => v),
  };
}

/**
 * @param precedents produits déjà lus (data/catalogue/brut/<id>.json) : on ne relit que les nouvelles pages
 *                   puis les plus anciennes, dans la limite de maxPages.
 */
export async function extraire(audit, marque, { log = () => {}, maxPages = 500, precedents = [] } = {}) {
  const origine = new URL(audit.urlFinale).origin;
  const prefixe = prefixeLocale(audit.urlFinale);
  // Marque logée dans un site plus large (nike.com/acg) : mot-clé tiré du chemin de la fiche.
  const chemin = new URL(audit.url).pathname.split("/").filter((s) => s && !SEGMENT_LOCALE.test(s) && !/index|home/i.test(s));
  const motCle = chemin.length ? chemin[chemin.length - 1].toLowerCase() : null;

  const urls = await urlsProduit(origine, prefixe, motCle);
  log(`${urls.length} pages produit dans les sitemaps (préfixe « ${prefixe || "—"} »${motCle ? `, mot-clé « ${motCle} »` : ""})`);
  const enSitemap = new Set(urls);
  const parUrl = new Map(precedents.filter((p) => enSitemap.has(p.url)).map((p) => [p.url, p]));
  const nouvelles = urls.filter((u) => !parUrl.has(u));
  const anciennes = [...parUrl.values()].sort((a, b) => (a.luLe ?? "").localeCompare(b.luLe ?? "")).map((p) => p.url);
  const aLire = [...nouvelles, ...anciennes].slice(0, maxPages);

  const erreurs = [];
  let lues = 0, sansJsonLd = 0, devise = audit.devise ?? null;
  for (const url of aLire) {
    const r = await obtenirSiPermis(url, { accept: "text/html" });
    lues++;
    if (r.antiBot) { erreurs.push(`anti-bot (${r.antiBot}) après ${lues} pages : arrêt`); break; }
    if (r.statut !== 200) { if (r.statut === 404 || r.statut === 410) parUrl.delete(url); continue; }
    const p = lirePage(r.corps, url);
    if (!p) { sansJsonLd++; continue; }
    p.luLe = new Date().toISOString();
    devise = p.devise ?? devise;
    parUrl.set(url, p);
    if (lues % 50 === 0) log(`${lues}/${aLire.length} pages lues`);
  }
  if (sansJsonLd) erreurs.push(`${sansJsonLd} pages sans JSON-LD Product`);
  return { devise: devise ?? "EUR", produits: [...parUrl.values()], pages: lues, restant: Math.max(0, nouvelles.length - lues), totalSitemap: urls.length, erreurs };
}

// Phase 2 — normalisation : data/catalogue/brut/<id>.json → data/catalogue/articles/<id>.json (schéma Article).
// Catégorie (liste fermée), genre, familles de couleur, tailles comparables, matières, prix en EUR (taux BCE du jour),
// exclusions (cartes cadeaux, échantillons, prix nul, objets hors mode, sans image).
//
// Usage :
//   node scripts/catalogue/normaliser.mjs                 (toutes les marques extraites)
//   node scripts/catalogue/normaliser.mjs --marque=39
//   node scripts/catalogue/normaliser.mjs --images=1500   (analyses d'image max pour les couleurs ambiguës ; 800 par défaut)
//   node scripts/catalogue/normaliser.mjs --rapport       (affiche le rapport sans rien recalculer)
// Sorties : data/catalogue/articles/<id>.json, data/catalogue/rapport-normalisation.json
import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { RACINE, obtenir, obtenirImage, pool } from "./lib/http.mjs";
import { categoriser, genreDe, familleDe, familleDepuisRGB, normaliserTaille, GROUPE_TAILLE, matieresDe, texteDe, plat } from "./lib/normes.mjs";
import { GENRE_PAR_DEFAUT, MARQUES_ECARTEES } from "./config.mjs";

const args = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v] = a.replace(/^--/, "").split("="); return [k, v ?? true]; }));
const D_BRUT = path.join(RACINE, "data/catalogue/brut");
const D_ART = path.join(RACINE, "data/catalogue/articles");
const F_RAPPORT = path.join(RACINE, "data/catalogue/rapport-normalisation.json");
const F_COULEURS_IMG = path.join(RACINE, "data/catalogue/couleurs-images.json");

const slugifier = (s) => String(s).normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/&/g, " ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

// Slugs de marque identiques à src/data/brands.ts (même ordre, même règle de suffixe)
const TOUTES = JSON.parse(await fs.readFile(path.join(RACINE, "src/data/brands.json"), "utf8"));
const SLUG = new Map();
{ const vus = new Set(); for (const m of [...TOUTES].sort((a, b) => a.id - b.id)) { const b = slugifier(m.name) || `marque-${m.id}`; let s = b; for (let n = 2; vus.has(s); n++) s = `${b}-${n}`; vus.add(s); SLUG.set(m.id, s); } }

// ─── Taux de change : BCE (eurofxref-daily.xml, public, sans clé, mis à jour chaque jour ouvré vers 16 h CET) ───
async function taux() {
  const r = await obtenir("https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml", { accept: "application/xml" });
  const t = { EUR: 1 };
  for (const m of r.corps.matchAll(/currency=['"]([A-Z]{3})['"]\s+rate=['"]([\d.]+)['"]/g)) t[m[1]] = Number(m[2]);
  const date = r.corps.match(/time=['"](\d{4}-\d{2}-\d{2})['"]/)?.[1] ?? null;
  if (Object.keys(t).length < 10) throw new Error("taux BCE illisibles");
  return { t, date };
}

// ─── Couleur dominante d'une image, fond ignoré (même esprit que scripts/couleurs.mjs) ───
async function familleImage(buf) {
  const { data, info } = await sharp(buf).resize(56, 56, { fit: "inside" }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const px = (x, y) => { const i = (y * w + x) * 3; return [data[i], data[i + 1], data[i + 2]]; };
  // Fond = moyenne des pixels du bord
  let br = 0, bg = 0, bb = 0, nb = 0;
  for (let x = 0; x < w; x++) for (const y of [0, h - 1]) { const [r, g, b] = px(x, y); br += r; bg += g; bb += b; nb++; }
  for (let y = 0; y < h; y++) for (const x of [0, w - 1]) { const [r, g, b] = px(x, y); br += r; bg += g; bb += b; nb++; }
  br /= nb; bg /= nb; bb /= nb;
  const votes = new Map();
  let n = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const [r, g, b] = px(x, y);
    if (Math.hypot(r - br, g - bg, b - bb) < 34) continue;
    // Peau (mannequin) : on l'écarte grossièrement pour ne pas tirer vers beige / rose
    if (r > 95 && g > 40 && b > 20 && r > g && r > b && r - Math.min(g, b) > 15 && Math.abs(r - g) > 15 && r - b > 30 && r - b < 110 && r > 150) continue;
    const f = familleDepuisRGB(r, g, b);
    votes.set(f, (votes.get(f) ?? 0) + 1);
    n++;
  }
  if (n < w * h * 0.06) return null;
  return [...votes.entries()].sort((a, b) => b[1] - a[1])[0][0];
}

// JSON-LD : la couleur peut arriver en tableau ou en objet ({ name }) : on ramène tout à du texte.
const texte = (c) => (Array.isArray(c) ? c.map(texte).filter(Boolean).join(" / ") : c && typeof c === "object" ? texte(c.name ?? c.value ?? "") : c == null ? "" : String(c).trim());

function couleursDe(p) {
  const noms = [...new Set(p.variantes.map((v) => texte(v.couleur)).filter(Boolean))];
  if (noms.length) return { noms, source: "variante" };
  const tag = p.tags.map((t) => t.match(/(?:filter)?colou?r(?:e)?\s*[|:_-]\s*(.+)$/i)?.[1]).find(Boolean);
  if (tag && !/warm|cold|cool|colors?$/i.test(tag)) return { noms: [tag.replace(/\b\w/g, (c) => c.toUpperCase()).replace(/\B\w+/g, (s) => s.toLowerCase())], source: "tag" };
  if (texte(p.couleurProduit)) return { noms: [texte(p.couleurProduit)], source: "jsonld" };
  // Dans le nom : « 3 Cut Wide Baseball Tee - Brown - Over Dye », « Overshirt in Navy », « Jacket (Black) »
  const segs = p.nom.split(/\s+[-–—|]\s+|\s*\(\s*|\s*\)\s*|,\s*/).map((s) => s.trim()).filter(Boolean).slice(1);
  const enIn = p.nom.match(/\b(?:in|en)\s+([A-Za-zÀ-ÿ' ]{3,30})$/i)?.[1];
  for (const s of [...(enIn ? [enIn] : []), ...segs.reverse()]) if (s.split(/\s+/).length <= 3 && familleDe(s)) return { noms: [s], source: "nom" };
  return { noms: [], source: null };
}

function prixDe(p) {
  const valides = p.variantes.filter((v) => Number.isFinite(v.prix) && v.prix > 0);
  if (!valides.length) return null;
  const dispo = valides.filter((v) => v.dispo);
  const base = (dispo.length ? dispo : valides).reduce((a, b) => (b.prix < a.prix ? b : a));
  return { prix: base.prix, prixBarre: base.prixBarre ?? undefined };
}

// ─── Normalisation d'une marque ──────────────────────────────────────────────
async function normaliserMarque(brut, T, file) {
  const slug = SLUG.get(brut.brandId);
  const devise = brut.devise;
  const taux = T.t[devise];
  const exclus = { prix: 0, image: 0, horsMode: 0, doublon: 0 };
  if (!taux) throw new Error(`devise ${devise} absente des taux BCE`);
  const ids = new Set();
  const articles = [];
  for (const p of brut.produits) {
    const cat = categoriser(p);
    if (cat.exclu) { exclus.horsMode++; continue; }
    const px = prixDe(p);
    if (!px) { exclus.prix++; continue; }
    const images = [...new Set(p.images.filter(Boolean))];
    if (!images.length) { exclus.image++; continue; }

    let id = `${slug}-${slugifier(p.handle).slice(0, 80) || slugifier(p.nom).slice(0, 80)}`;
    if (ids.has(id)) { exclus.doublon++; continue; }
    ids.add(id);

    const texteGenre = [p.nom, p.type, p.tags.join(" "), p.fil.join(" "), new URL(p.url).pathname.replace(/[-/]/g, " ")].join(" ");
    const genre = genreDe(texteGenre) ?? GENRE_PAR_DEFAUT[brut.brandId] ?? null; // non précisé par la marque : laissé vide plutôt que « mixte » par défaut
    const groupe = GROUPE_TAILLE(cat.categorie);

    // Tailles : une entrée par label, disponible si au moins une variante de ce label l'est
    const parTaille = new Map();
    for (const v of p.variantes) if (v.taille != null && String(v.taille).trim()) parTaille.set(String(v.taille).trim(), (parTaille.get(String(v.taille).trim()) ?? false) || v.dispo);
    const valeurs = [...parTaille.keys()];
    const tailles = valeurs.map((label) => ({ label, normalisee: normaliserTaille(label, { groupe, genre, devise, valeurs }) ?? label, dispo: !!parTaille.get(label), connue: normaliserTaille(label, { groupe, genre, devise, valeurs }) != null }));
    if (!tailles.length && p.variantes.length === 1 && ["sac", "casquette / bonnet", "lunettes", "bijoux", "accessoire"].includes(cat.categorie)) tailles.push({ label: "TU", normalisee: "TU", dispo: p.variantes[0].dispo, connue: true });

    // Couleurs
    const { noms, source } = couleursDe(p);
    const couleurs = noms.map((nom) => {
      const famille = familleDe(nom);
      if (!famille) {
        const image = p.variantes.find((v) => texte(v.couleur) === nom && v.image)?.image ?? images[0];
        file.push({ cle: `${brut.brandId}|${plat(nom)}`, image, nom, brandId: brut.brandId });
      }
      return { nom: nom.replace(/\s+/g, " ").trim(), famille, cle: `${brut.brandId}|${plat(nom)}` };
    });
    if (!couleurs.length) { file.push({ cle: `img|${images[0]}`, image: images[0], nom: null, brandId: brut.brandId }); couleurs.push({ nom: null, famille: null, cle: `img|${images[0]}`, deduite: true }); }

    const description = texteDe(p.descriptionHtml);
    const matieres = matieresDe([description, p.nom, p.tags.filter((t) => /material|matiere|fabric/i.test(t)).join(" ")].join(" "));

    articles.push({
      id,
      brandId: brut.brandId,
      nom: p.nom.replace(/\s+/g, " ").trim(),
      description,
      url: p.url,
      categorie: cat.categorie,
      genre,
      prix: px.prix,
      ...(px.prixBarre ? { prixBarre: px.prixBarre } : {}),
      devise,
      prixEUR: Math.round((px.prix / taux) * 100) / 100,
      couleurs,
      tailles,
      matieres,
      images,
      miniature: `/catalogue/miniatures/${id}.webp`,
      dispo: p.variantes.some((v) => v.dispo),
      releveLe: (p.luLe ?? brut.releveLe).slice(0, 10),
      _src: { categorie: cat.source, couleurs: source },
    });
  }
  return { articles, exclus };
}

// ─── Exécution ───────────────────────────────────────────────────────────────
async function rapport() {
  const r = JSON.parse(await fs.readFile(F_RAPPORT, "utf8"));
  const tri = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]);
  const lignes = (o, n = 99) => tri(o).slice(0, n).map(([k, v]) => `    ${String(k).padEnd(22)} ${String(v).padStart(6)}`).join("\n");
  console.log(`\n${r.total.toLocaleString("fr-FR")} articles normalisés · ${r.marques.length} marques · taux BCE du ${r.tauxDate}`);
  console.log(`Exclus : ${JSON.stringify(r.exclusTotal)}`);
  console.log("\nArticles par marque :\n" + r.marques.map((m) => `    ${m.nom.padEnd(24)} ${String(m.articles).padStart(6)}   (bruts ${m.bruts}${m.restant ? `, ${m.restant} pages encore à lire` : ""})`).join("\n"));
  console.log("\nPar catégorie :\n" + lignes(r.parCategorie));
  console.log("\nPar famille de couleur (une entrée par couleur d'article) :\n" + lignes(r.parFamille));
  console.log("\nTailles normalisées (30 premières) :\n" + lignes(r.parTaille, 30));
  console.log(`\nTailles non reconnues : ${r.taillesInconnues.total} entrées — exemples : ${r.taillesInconnues.exemples.slice(0, 25).join(" · ")}`);
  console.log(`Genre : ${JSON.stringify(r.parGenre)}`);
  console.log(`\nNoms de couleur non classés par mot-clé : ${r.couleursNonClassees.length} — ${r.couleursNonClassees.filter((c) => c.famille).length} rangés grâce à l'image, ${r.couleursNonClassees.filter((c) => !c.famille).length} toujours sans famille.`);
}

if (!args.rapport) {
  const T = await taux();
  const ids = args.marque ? new Set(String(args.marque).split(",").map(Number)) : null;
  const fichiers = (await fs.readdir(D_BRUT)).filter((f) => /^\d+\.json$/.test(f) && !MARQUES_ECARTEES[Number(f.replace(".json", ""))] && (!ids || ids.has(Number(f.replace(".json", "")))));
  await fs.mkdir(D_ART, { recursive: true });
  const memo = await fs.readFile(F_COULEURS_IMG, "utf8").then(JSON.parse).catch(() => ({}));

  const resultats = [];
  const file = [];
  for (const f of fichiers) {
    const brut = JSON.parse(await fs.readFile(path.join(D_BRUT, f), "utf8"));
    if (!brut.devise) { console.log(`  ⚠ ${brut.nom} : devise inconnue, ignorée`); continue; }
    const r = await normaliserMarque(brut, T, file);
    resultats.push({ brut, ...r });
  }

  // Couleurs ambiguës : une analyse d'image par (marque, nom de couleur), mémorisée d'un passage à l'autre.
  const aFaire = [...new Map(file.filter((x) => !(x.cle in memo)).map((x) => [x.cle, x])).values()]
    .sort((a, b) => (a.nom ? 0 : 1) - (b.nom ? 0 : 1)) // les noms marketing d'abord, puis les articles sans couleur
    .slice(0, Number(args.images) || 800);
  if (aFaire.length) console.log(`Analyse d'image pour ${aFaire.length} couleurs ambiguës (1 req/s par domaine)…`);
  let k = 0;
  await pool(aFaire, 8, async (x) => {
    const buf = await obtenirImage(x.image);
    let f = null;
    if (buf) { try { f = await familleImage(buf); } catch {} }
    memo[x.cle] = f;
    if (++k % 50 === 0) { process.stdout.write(`\r  ${k}/${aFaire.length}`); await fs.writeFile(F_COULEURS_IMG, JSON.stringify(memo)); }
  });
  if (aFaire.length) process.stdout.write("\n");
  await fs.writeFile(F_COULEURS_IMG, JSON.stringify(memo));

  // Application des familles trouvées par l'image, écriture, statistiques
  const stats = { parCategorie: {}, parFamille: {}, parTaille: {}, parGenre: {}, taillesInconnues: { total: 0, exemples: [] }, exclusTotal: {}, marques: [] };
  const inc = (o, k, n = 1) => (o[k] = (o[k] ?? 0) + n);
  const nonClassees = new Map();
  let total = 0;
  for (const { brut, articles, exclus } of resultats) {
    for (const a of articles) {
      for (const c of a.couleurs) {
        if (!c.famille) {
          c.famille = memo[c.cle] ?? null;
          if (c.nom) { const e = nonClassees.get(c.cle) ?? { marque: brut.nom, nom: c.nom, famille: c.famille, articles: 0 }; e.articles++; nonClassees.set(c.cle, e); }
          if (!c.nom && c.famille) { c.nom = c.famille.split(" / ")[0].replace(/^./, (s) => s.toUpperCase()); }
          if (c.famille) c.deduiteImage = true;
        }
        delete c.cle;
        inc(stats.parFamille, c.famille ?? "(sans famille)");
      }
      a.couleurs = a.couleurs.filter((c) => c.nom || c.famille);
      inc(stats.parCategorie, a.categorie);
      inc(stats.parGenre, a.genre);
      for (const t of a.tailles) {
        if (t.connue) inc(stats.parTaille, t.normalisee);
        else { stats.taillesInconnues.total++; if (stats.taillesInconnues.exemples.length < 80 && !stats.taillesInconnues.exemples.includes(t.label)) stats.taillesInconnues.exemples.push(t.label); }
        delete t.connue;
      }
    }
    for (const [k, v] of Object.entries(exclus)) inc(stats.exclusTotal, k, v);
    total += articles.length;
    stats.marques.push({ id: brut.brandId, nom: brut.nom, bruts: brut.produits.length, articles: articles.length, devise: brut.devise, restant: brut.restant ?? 0, exclus });
    await fs.writeFile(path.join(D_ART, `${brut.brandId}.json`), JSON.stringify(articles, null, 1));
  }
  stats.marques.sort((a, b) => b.articles - a.articles);
  await fs.writeFile(F_RAPPORT, JSON.stringify({ genereLe: new Date().toISOString(), tauxDate: T.date, sourceTaux: "BCE — https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml", total, ...stats, couleursNonClassees: [...nonClassees.values()].sort((a, b) => b.articles - a.articles) }, null, 1));
}
await rapport();

// Phase 2 — extraction brute du catalogue, marque par marque, selon la méthode trouvée par l'audit.
// Ne traite que les marques « ok » ou « partiel » de data/catalogue/audit.json, jamais les exclues (CGU, anti-bot…).
//
// Usage :
//   node scripts/catalogue/extraire.mjs                  (toutes les marques couvertes)
//   node scripts/catalogue/extraire.mjs --marque=39,25   (seulement ces ids)
//   node scripts/catalogue/extraire.mjs --max-pages=2000 (pages produit lues par marque JSON-LD et par passage ; 500 par défaut)
// Sortie : data/catalogue/brut/<brandId>.json (gitignoré), puis lancer normaliser.mjs.
import fs from "node:fs/promises";
import path from "node:path";
import { RACINE, pool } from "./lib/http.mjs";
import * as shopify from "./adaptateurs/shopify.mjs";
import * as jsonld from "./adaptateurs/jsonld.mjs";
import * as woocommerce from "./adaptateurs/woocommerce.mjs";
import { MARQUES_ECARTEES } from "./config.mjs";

const ADAPTATEURS = { shopify, jsonld, woocommerce };
const args = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v] = a.replace(/^--/, "").split("="); return [k, v ?? true]; }));
const DOSSIER = path.join(RACINE, "data/catalogue/brut");

const audit = JSON.parse(await fs.readFile(path.join(RACINE, "data/catalogue/audit.json"), "utf8"));
const MARQUES = new Map(JSON.parse(await fs.readFile(path.join(RACINE, "src/data/brands.json"), "utf8")).map((m) => [m.id, m]));
const ids = args.marque ? new Set(String(args.marque).split(",").map(Number)) : null;
const cibles = audit.marques.filter((a) => (a.statut === "ok" || a.statut === "partiel") && !a.exclu && !MARQUES_ECARTEES[a.id] && ADAPTATEURS[a.methode] && (!ids || ids.has(a.id)));

await fs.mkdir(DOSSIER, { recursive: true });
console.log(`Extraction de ${cibles.length} marque(s)…`);
const traiter = async (a) => {
  const fichier = path.join(DOSSIER, `${a.id}.json`);
  const precedent = await fs.readFile(fichier, "utf8").then(JSON.parse).catch(() => null);
  const debut = Date.now();
  const log = (m) => { if (args.verbeux) console.log(`  [${a.nom}] ${m}`); };
  try {
    const r = await ADAPTATEURS[a.methode].extraire(a, MARQUES.get(a.id), { log, maxPages: Number(args["max-pages"]) || 500, precedents: precedent?.produits ?? [] });
    // Une extraction vide (429, panne) n'écrase jamais un relevé précédent non vide.
    // Une forte baisse (moins de la moitié du relevé précédent) est traitée pareil : blocage passager probable.
    const nPrec = precedent?.produits?.length ?? 0;
    if (nPrec >= 20 && r.produits.length < nPrec / 2) { console.log(`  ⚠ ${a.nom} : ${r.produits.length} produits contre ${nPrec} au relevé précédent (${r.erreurs.join(" · ")}), relevé précédent conservé`); return { id: a.id, nom: a.nom, n: nPrec }; }
    if (!r.produits.length && precedent?.produits?.length) { console.log(`  ⚠ ${a.nom} : 0 produit cette fois (${r.erreurs.join(" · ")}), relevé précédent conservé`); return { id: a.id, nom: a.nom, n: precedent.produits.length }; }
    await fs.writeFile(fichier, JSON.stringify({ brandId: a.id, nom: a.nom, methode: a.methode, devise: r.devise, releveLe: new Date().toISOString(), totalSitemap: r.totalSitemap ?? null, restant: r.restant ?? 0, erreurs: r.erreurs, produits: r.produits }));
    const s = Math.round((Date.now() - debut) / 1000);
    console.log(`  ✓ ${a.nom.padEnd(24)} ${String(r.produits.length).padStart(6)} produits  ${a.methode.padEnd(11)} ${r.devise}  ${s}s${r.restant ? `  (${r.restant} pages restantes)` : ""}${r.erreurs.length ? "  ⚠ " + r.erreurs.join(" · ") : ""}`);
    return { id: a.id, nom: a.nom, n: r.produits.length, restant: r.restant ?? 0 };
  } catch (e) {
    console.log(`  ✗ ${a.nom} : ${e.message}`);
    return { id: a.id, nom: a.nom, n: precedent?.produits?.length ?? 0, erreur: e.message };
  }
};
// Shopify limite les requêtes par adresse IP sur l'ensemble de ses boutiques : on les traite une par une,
// pendant que les autres méthodes (un domaine chacune) avancent en parallèle.
const [bShopify, bAutres] = await Promise.all([
  pool(cibles.filter((a) => a.methode === "shopify"), 1, traiter),
  pool(cibles.filter((a) => a.methode !== "shopify"), Number(args.concurrence) || 8, traiter),
]);
const bilan = [...bShopify, ...bAutres];
const total = bilan.reduce((s, b) => s + b.n, 0);
console.log(`\n${total.toLocaleString("fr-FR")} produits bruts sur ${bilan.filter((b) => b.n).length} marques.`);
const restant = bilan.reduce((s, b) => s + (b.restant || 0), 0);
if (restant) console.log(`${restant.toLocaleString("fr-FR")} pages produit restent à lire (relancer plus tard pour continuer).`);

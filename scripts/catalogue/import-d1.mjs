#!/usr/bin/env node
// Import des articles normalisés (data/catalogue/articles/*.json) dans la base D1 du catalogue.
//
//   node scripts/catalogue/import-d1.mjs              → base locale (.wrangler/state, utilisée par wrangler pages dev)
//   node scripts/catalogue/import-d1.mjs --remote     → base en ligne (CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID,
//                                                       CATALOGUE_D1_ID dans l'environnement ; jamais dans le code)
//   options : --marque=20,39 · --sql-seulement (écrit les fichiers SQL sans les exécuter)
//
// Idempotent : le schéma est créé s'il manque, chaque article est inséré ou mis à jour (ON CONFLICT).
// Un article absent du relevé de sa marque passe en `retire = 1` (jamais effacé), sauf si le relevé de la marque
// paraît incomplet (moins de la moitié des articles actifs en base) : on suppose alors un blocage passager.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { MARQUES_ECARTEES } from "./config.mjs";

const ICI = path.dirname(fileURLToPath(import.meta.url));
const RACINE = path.resolve(ICI, "../..");
const DOSSIER = path.join(RACINE, "data/catalogue/articles");
const TRAVAIL = path.join(RACINE, ".wrangler/tmp/catalogue-import");
const ETAT = path.join(RACINE, ".wrangler/state");

/** Base locale : identifiant fixe, repris par `wrangler pages dev --d1 CATALOGUE=…` (voir docs/catalogue.md) */
export const D1_LOCAL_ID = "00000000-0000-4000-8000-00000000ca7a";

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, v] = a.replace(/^--/, "").split("=");
    return [k, v ?? true];
  }),
);
const distant = !!args.remote;
const filtre = args.marque ? new Set(String(args.marque).split(",").map(Number)) : null;

// En CI : jeton API dans l'environnement. En local : la connexion « wrangler login » suffit.
if (distant && !process.env.CATALOGUE_D1_ID) {
  console.error("--remote demande CATALOGUE_D1_ID dans l'environnement (et CLOUDFLARE_API_TOKEN en CI, sinon wrangler login).");
  process.exit(1);
}

// ── SQL ──
const q = (v) =>
  v == null || (typeof v === "number" && !Number.isFinite(v))
    ? "NULL"
    : typeof v === "number"
      ? String(v)
      : typeof v === "boolean"
        ? v ? "1" : "0"
        : "'" + String(v).replace(/'/g, "''") + "'";
const sansAccents = (s) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

/** INSERT multi-lignes découpé : une instruction D1 en ligne doit rester sous 100 Ko */
function inserer(table, colonnes, lignes, suite = "", max = 60_000) {
  const sorties = [];
  let lot = [];
  let taille = 0;
  const vider = () => {
    if (!lot.length) return;
    sorties.push(`INSERT INTO ${table} (${colonnes.join(", ")}) VALUES\n${lot.join(",\n")}${suite};`);
    lot = [];
    taille = 0;
  };
  for (const l of lignes) {
    const t = `(${l.map(q).join(", ")})`;
    const octets = Buffer.byteLength(t); // la limite D1 porte sur les octets (accents, japonais…), pas les caractères
    if (taille + octets > max) vider();
    lot.push(t);
    taille += octets + 2;
  }
  vider();
  return sorties;
}

// ── Lecture des articles ──
const audit = JSON.parse(fs.readFileSync(path.join(RACINE, "data/catalogue/audit.json"), "utf8"));
const NOMS = new Map(audit.marques.map((m) => [m.id, m.nom]));
const LOT = new Date().toISOString();
const AUJOURDHUI = LOT.slice(0, 10);

const fichiers = fs.readdirSync(DOSSIER).filter((f) => f.endsWith(".json"));
const marques = [];
for (const f of fichiers) {
  const liste = JSON.parse(fs.readFileSync(path.join(DOSSIER, f), "utf8"));
  if (!Array.isArray(liste) || !liste.length) continue;
  const id = liste[0].brandId;
  if (MARQUES_ECARTEES[id] || (filtre && !filtre.has(id))) continue;
  marques.push({ id, nom: NOMS.get(id) ?? String(id), articles: liste });
}
if (!marques.length) {
  console.error("Aucun article à importer (lancer d'abord normaliser.mjs).");
  process.exit(1);
}

const COLONNES = ["id", "brand_id", "nom", "description", "url", "categorie", "genre", "prix", "devise", "prix_eur", "images", "miniature", "dispo", "retire", "releve_le", "ajoute_le", "recherche", "melange", "lot"];
// Mise à jour : tout sauf ajoute_le (date de première apparition, base du tri « nouveau »)
const MAJ = ` ON CONFLICT(id) DO UPDATE SET ${COLONNES.filter((c) => !["id", "ajoute_le"].includes(c))
  .map((c) => `${c} = excluded.${c}`)
  .join(", ")}`;

const blocs = [fs.readFileSync(path.join(ICI, "schema.sql"), "utf8")];
let total = 0;
for (const m of marques) {
  const vus = new Set();
  const articles = m.articles.filter((a) => !vus.has(a.id) && vus.add(a.id));
  total += articles.length;
  // Ordre « pertinence » sans texte : rang dans la marque × 1000 + décalage propre à la marque → les marques alternent
  const decalage = (m.id * 7919) % 1000;
  const sql = [`-- ${m.nom} (${m.id}) : ${articles.length} articles`];
  for (const t of ["article_couleurs", "article_tailles", "article_matieres"])
    sql.push(`DELETE FROM ${t} WHERE article_id IN (SELECT id FROM articles WHERE brand_id = ${m.id});`);
  sql.push(
    ...inserer(
      "articles",
      COLONNES,
      articles.map((a, rang) => [
        a.id, m.id, a.nom, a.description ?? null, a.url, a.categorie, a.genre ?? null,
        a.prix ?? null, a.devise ?? null, a.prixEUR ?? null, JSON.stringify(a.images ?? []), a.miniature ?? null,
        a.dispo !== false, 0, a.releveLe ?? AUJOURDHUI, a.releveLe ?? AUJOURDHUI,
        sansAccents([m.nom, a.nom, a.categorie, ...(a.couleurs ?? []).flatMap((c) => [c.nom, c.famille]), ...(a.matieres ?? [])].filter(Boolean).join(" ")),
        rang * 1000 + decalage, LOT,
      ]),
      MAJ,
    ),
  );
  sql.push(...inserer("article_couleurs", ["article_id", "nom", "famille"], articles.flatMap((a) => (a.couleurs ?? []).map((c) => [a.id, c.nom ?? null, c.famille ?? null]))));
  sql.push(...inserer("article_tailles", ["article_id", "label", "normalisee", "dispo"], articles.flatMap((a) => (a.tailles ?? []).map((t) => [a.id, String(t.label), String(t.normalisee ?? t.label), t.dispo !== false]))));
  sql.push(...inserer("article_matieres", ["article_id", "matiere"], articles.flatMap((a) => [...new Set(a.matieres ?? [])].map((x) => [a.id, x]))));
  // Index plein texte de la marque, reconstruit à partir des articles actifs
  sql.push(`DELETE FROM articles_fts WHERE id IN (SELECT id FROM articles WHERE brand_id = ${m.id});`);
  // Disparus : retirés, sauf relevé manifestement incomplet
  sql.push(
    `UPDATE articles SET retire = 1 WHERE brand_id = ${m.id} AND lot <> ${q(LOT)} AND retire = 0
  AND (SELECT COUNT(*) FROM articles WHERE brand_id = ${m.id} AND lot = ${q(LOT)}) * 2 >= (SELECT COUNT(*) FROM articles WHERE brand_id = ${m.id} AND retire = 0);`,
  );
  blocs.push(sql.join("\n"));
}
// Index plein texte : seulement les articles actifs (après le marquage des retirés)
for (const m of marques)
  blocs.push(`INSERT INTO articles_fts (id, recherche) SELECT id, recherche FROM articles WHERE brand_id = ${m.id} AND retire = 0;`);
blocs.push("ANALYZE;");
blocs.push(
  `INSERT INTO catalogue_meta (cle, valeur) VALUES ('dernier_import', ${q(LOT)}) ON CONFLICT(cle) DO UPDATE SET valeur = excluded.valeur;`,
);

// Fichiers d'environ 5 Mo (wrangler d1 execute --file)
fs.rmSync(TRAVAIL, { recursive: true, force: true }); // dossier temporaire propre au script, régénéré à chaque import
fs.mkdirSync(TRAVAIL, { recursive: true });
const parties = [];
let courant = "";
for (const b of blocs) {
  if (courant && courant.length + b.length > 5_000_000) {
    parties.push(courant);
    courant = "";
  }
  courant += b + "\n";
}
if (courant) parties.push(courant);
const chemins = parties.map((p, i) => {
  const c = path.join(TRAVAIL, `import-${String(i + 1).padStart(3, "0")}.sql`);
  fs.writeFileSync(c, p);
  return c;
});
console.log(`${total.toLocaleString("fr-FR")} articles de ${marques.length} marques → ${chemins.length} fichier(s) SQL dans ${path.relative(RACINE, TRAVAIL)}`);
if (args["sql-seulement"]) process.exit(0);

// Configuration wrangler minimale, propre aux outils du catalogue (pas de wrangler.toml à la racine du projet Pages)
const config = path.join(TRAVAIL, "wrangler.toml");
fs.writeFileSync(
  config,
  `name = "rework-catalogue-outils"\ncompatibility_date = "2026-12-01"\n\n[[d1_databases]]\nbinding = "CATALOGUE"\ndatabase_name = "rework-catalogue"\ndatabase_id = "${distant ? process.env.CATALOGUE_D1_ID : D1_LOCAL_ID}"\n`,
);

const debut = Date.now();
for (const [i, c] of chemins.entries()) {
  const r = spawnSync(
    "npx",
    ["--yes", "wrangler@4", "d1", "execute", "CATALOGUE", distant ? "--remote" : "--local", "--file", JSON.stringify(c), "-c", JSON.stringify(config), ...(distant ? [] : ["--persist-to", JSON.stringify(ETAT)]), "--yes"],
    { cwd: RACINE, shell: true, stdio: ["ignore", "pipe", "pipe"], encoding: "utf8" },
  );
  if (r.status !== 0) {
    console.error(`✗ partie ${i + 1}/${chemins.length} :\n${(r.stderr || r.stdout).slice(-2000)}`);
    process.exit(1);
  }
  console.log(`  ✓ partie ${i + 1}/${chemins.length}`);
}
console.log(`Import ${distant ? "en ligne" : "local"} terminé en ${Math.round((Date.now() - debut) / 1000)} s.`);

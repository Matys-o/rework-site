// Recherche visuelle du catalogue : vecteurs MobileCLIP (famille CLIP) des photos d'articles, projetés en 192 dimensions, envoyés dans
// l'index Cloudflare Vectorize « rework-catalogue-visuel » (binding VISUEL du projet Pages).
//
//   node scripts/catalogue/vecteurs.mjs                    → calcule les vecteurs manquants (reprise automatique)
//   node scripts/catalogue/vecteurs.mjs --max=500          → au plus 500 nouvelles images (nuit, ou essai)
//   node scripts/catalogue/vecteurs.mjs --projection       → (re)calcule la projection 512 → 192 (une fois, puis figée)
//   node scripts/catalogue/vecteurs.mjs --envoyer          → écrit le NDJSON et l'envoie dans Vectorize (wrangler)
//
// Images : la première photo de chaque article, en version légère (~400 px) quand le CDN sait la réduire, téléchargée
// avec le même rythme (1 requête/s par domaine), le même User-Agent et le même respect de robots.txt que le relevé
// (lib/http.mjs). Les images restent dans le cache local : seuls les vecteurs partent chez Cloudflare.
//
// Pourquoi 192 dimensions : le plan gratuit de Vectorize stocke 5 millions de dimensions ; 24 000 articles × 512 = 12,3 M.
// La projection (ACP sur les vecteurs du catalogue) est figée dans public/catalogue/projection-clip.bin : le navigateur
// s'en sert pour projeter la photo du visiteur dans le même espace. La recalculer oblige à tout renvoyer.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { AutoProcessor, CLIPVisionModelWithProjection, RawImage, env } from "@huggingface/transformers";
import { obtenirImage, pool, RACINE } from "./lib/http.mjs";
import { MARQUES_ECARTEES } from "./config.mjs";

// MobileCLIP S0 : 11,8 Mo en version compressée, hébergé sur le site (public/catalogue/modele) pour le navigateur
export const MODELE = "Xenova/mobileclip_s0";
export const DIMENSIONS = 192;
const INDEX_VECTORIZE = "rework-catalogue-visuel";

const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, v] = a.replace(/^--/, "").split("=");
    return [k, v ?? true];
  }),
);
const DOSSIER = path.join(RACINE, "data/catalogue/vecteurs");
const MEMO = path.join(DOSSIER, "mobileclip-s0-512.ndjson"); // { u: url d'image, v: base64 Float32[512] } par ligne
const PROJECTION = path.join(RACINE, "public/catalogue/projection-clip.bin"); // Float32 : moyenne[512] puis matrice[192×512]
const ARTICLES = path.join(RACINE, "data/catalogue/articles");
fs.mkdirSync(DOSSIER, { recursive: true });

// ─── Articles : id + première image ─────────────────────────────────────────
function lireArticles() {
  const ecartees = new Set(Object.keys(MARQUES_ECARTEES).map(Number));
  const liste = [];
  for (const f of fs.readdirSync(ARTICLES).filter((x) => x.endsWith(".json"))) {
    for (const a of JSON.parse(fs.readFileSync(path.join(ARTICLES, f), "utf8"))) {
      if (ecartees.has(a.brandId) || !a.images?.[0]) continue;
      liste.push({ id: a.id, brandId: a.brandId, categorie: a.categorie, image: a.images[0] });
    }
  }
  return liste;
}

// ─── Mémo des vecteurs déjà calculés (par URL d'image) ──────────────────────
const versB64 = (f32) => Buffer.from(f32.buffer, f32.byteOffset, f32.byteLength).toString("base64");
const deB64 = (s) => {
  const b = Buffer.from(s, "base64");
  return new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4);
};
function lireMemo() {
  const m = new Map();
  if (!fs.existsSync(MEMO)) return m;
  for (const l of fs.readFileSync(MEMO, "utf8").split("\n")) {
    if (!l) continue;
    try {
      const { u, v } = JSON.parse(l);
      m.set(u, deB64(v));
    } catch {}
  }
  return m;
}

// ─── Calcul des vecteurs manquants ──────────────────────────────────────────
async function calculer() {
  const articles = lireArticles();
  const memo = lireMemo();
  const vus = new Set();
  let restants = articles.filter((a) => !memo.has(a.image) && !vus.has(a.image) && vus.add(a.image));
  const total = restants.length;
  if (args.max) restants = restants.slice(0, Number(args.max));
  console.log(`${articles.length} articles · ${memo.size} vecteurs connus · ${total} images à traiter (${restants.length} ce tour-ci)`);
  if (!restants.length) return;

  // Les mêmes fichiers que le navigateur (public/catalogue/modele) : vecteurs identiques des deux côtés
  env.allowRemoteModels = false;
  env.localModelPath = path.join(RACINE, "public/catalogue/modele") + path.sep;
  const proc = await AutoProcessor.from_pretrained(MODELE);
  const modele = await CLIPVisionModelWithProjection.from_pretrained(MODELE, { dtype: "q8" });

  // Un seul calcul à la fois (le modèle), pendant que les téléchargements avancent sur les autres domaines
  let file = Promise.resolve();
  const vectoriser = (buf) => {
    const p = file.then(async () => {
      const img = await RawImage.read(new Blob([buf]));
      const { image_embeds } = await modele(await proc(img));
      return normaliser(Float32Array.from(image_embeds.data));
    });
    file = p.catch(() => {});
    return p;
  };

  const sortie = fs.createWriteStream(MEMO, { flags: "a" });
  let faits = 0, echecs = 0;
  const debut = Date.now();
  await pool(restants, 12, async (a) => {
    const buf = await obtenirImage(a.image);
    if (!buf) return void echecs++;
    try {
      const v = await vectoriser(buf);
      sortie.write(JSON.stringify({ u: a.image, v: versB64(v) }) + "\n");
      if (++faits % 200 === 0) {
        const min = (Date.now() - debut) / 60000;
        console.log(`  ${faits}/${restants.length} · ${echecs} échecs · ${(faits / min).toFixed(0)}/min`);
      }
    } catch {
      echecs++;
    }
  });
  await new Promise((r) => sortie.end(r));
  console.log(`Fini : ${faits} vecteurs, ${echecs} images illisibles ou refusées, en ${((Date.now() - debut) / 60000).toFixed(1)} min.`);
}

function normaliser(v) {
  let n = 0;
  for (const x of v) n += x * x;
  n = Math.sqrt(n) || 1;
  for (let i = 0; i < v.length; i++) v[i] /= n;
  return v;
}

// ─── Projection 512 → 192 (ACP par itération de puissance avec déflation) ────
function calculerProjection() {
  const vecteurs = [...lireMemo().values()];
  if (vecteurs.length < 1000) throw new Error(`Trop peu de vecteurs (${vecteurs.length}) pour une projection fiable.`);
  const D = 512;
  const moyenne = new Float64Array(D);
  for (const v of vecteurs) for (let i = 0; i < D; i++) moyenne[i] += v[i];
  for (let i = 0; i < D; i++) moyenne[i] /= vecteurs.length;
  // Covariance 512 × 512
  const cov = new Float64Array(D * D);
  const c = new Float64Array(D);
  for (const v of vecteurs) {
    for (let i = 0; i < D; i++) c[i] = v[i] - moyenne[i];
    for (let i = 0; i < D; i++) {
      const ci = c[i];
      const ligne = i * D;
      for (let j = i; j < D; j++) cov[ligne + j] += ci * c[j];
    }
  }
  for (let i = 0; i < D; i++) for (let j = i; j < D; j++) cov[j * D + i] = cov[i * D + j] /= vecteurs.length;

  const composantes = [];
  let varTotale = 0;
  for (let i = 0; i < D; i++) varTotale += cov[i * D + i];
  let varGardee = 0;
  for (let k = 0; k < DIMENSIONS; k++) {
    let b = new Float64Array(D).map(() => Math.random() - 0.5);
    let lambda = 0;
    for (let it = 0; it < 300; it++) {
      const nb = new Float64Array(D);
      for (let i = 0; i < D; i++) {
        let s = 0;
        const ligne = i * D;
        for (let j = 0; j < D; j++) s += cov[ligne + j] * b[j];
        nb[i] = s;
      }
      let n = 0;
      for (const x of nb) n += x * x;
      n = Math.sqrt(n);
      for (let i = 0; i < D; i++) nb[i] /= n;
      const delta = Math.abs(n - lambda);
      b = nb;
      lambda = n;
      if (delta < 1e-10) break;
    }
    composantes.push(b);
    varGardee += lambda;
    // Déflation : cov -= λ b bᵀ
    for (let i = 0; i < D; i++) for (let j = 0; j < D; j++) cov[i * D + j] -= lambda * b[i] * b[j];
  }
  const sortie = new Float32Array(D + DIMENSIONS * D);
  sortie.set(moyenne, 0);
  composantes.forEach((b, k) => sortie.set(b, D + k * D));
  fs.mkdirSync(path.dirname(PROJECTION), { recursive: true });
  fs.writeFileSync(PROJECTION, Buffer.from(sortie.buffer));
  console.log(
    `Projection ${D} → ${DIMENSIONS} sur ${vecteurs.length} vecteurs : ${((100 * varGardee) / varTotale).toFixed(1)} % de la variance gardée → ${path.relative(RACINE, PROJECTION)}`,
  );
}

export function lireProjection() {
  const b = fs.readFileSync(PROJECTION);
  const f = new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4);
  return { moyenne: f.subarray(0, 512), matrice: f.subarray(512) };
}

/** Même calcul que le navigateur (src/lib/catalogue/visuel.ts) : centrer, projeter, normaliser */
export function projeter(v, { moyenne, matrice }) {
  const sortie = new Float32Array(DIMENSIONS);
  for (let k = 0; k < DIMENSIONS; k++) {
    let s = 0;
    const base = k * 512;
    for (let i = 0; i < 512; i++) s += (v[i] - moyenne[i]) * matrice[base + i];
    sortie[k] = s;
  }
  return normaliser(sortie);
}

/** Identifiant Vectorize (64 octets max) : empreinte de l'id d'article ; l'id complet voyage dans les métadonnées */
const idVecteur = (id) => crypto.createHash("sha1").update(id).digest("base64url").slice(0, 22);

// ─── Envoi dans Vectorize ───────────────────────────────────────────────────
function envoyer() {
  const memo = lireMemo();
  const proj = lireProjection();
  const fichier = path.join(DOSSIER, "vectorize.ndjson");
  const lignes = [];
  for (const a of lireArticles()) {
    const v = memo.get(a.image);
    if (!v) continue;
    const p = projeter(v, proj);
    lignes.push(
      JSON.stringify({
        id: idVecteur(a.id),
        values: Array.from(p, (x) => Math.round(x * 1e5) / 1e5),
        metadata: { a: a.id, m: a.brandId, c: a.categorie },
      }),
    );
  }
  fs.writeFileSync(fichier, lignes.join("\n") + "\n");
  console.log(`${lignes.length} vecteurs → ${path.relative(RACINE, fichier)}`);
  if (args["sans-envoi"]) return;
  const r = spawnSync(
    "npx",
    ["--yes", "wrangler@4", "vectorize", "upsert", INDEX_VECTORIZE, "--file", fichier, "--batch-size", "1000"],
    { cwd: RACINE, stdio: "inherit", shell: process.platform === "win32" },
  );
  if (r.status !== 0) process.exit(r.status ?? 1);
  console.log("Envoi Vectorize terminé.");
}

if (args.projection) calculerProjection();
else if (args.envoyer) envoyer();
else await calculer();

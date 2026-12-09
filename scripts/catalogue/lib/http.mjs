// Client HTTP « poli » partagé par les scripts du catalogue.
// - User-Agent honnête, 1 requête/seconde max par hôte, délai d'expiration, reprise sur erreur.
// - Cache disque (data/catalogue/.cache/http) pour pouvoir relancer sans re-solliciter les sites.
// - robots.txt lu et respecté avant chaque chemin (RFC 9309 : 4xx = tout permis, 5xx/injoignable = rien).
// - Détection des protections anti-bot : on ne les contourne jamais, on s'arrête et on le signale.
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";

export const UA = "reworkbot/1.0 (+https://rework-archive.pages.dev)";
export const RACINE = path.resolve(import.meta.dirname, "../../..");
const DOSSIER_CACHE = path.join(RACINE, "data/catalogue/.cache/http");
const INTERVALLE_MS = 1000;
const DELAI_MS = 20000;
const TAILLE_MAX = 4 * 1024 * 1024;

let ttlCache = 24 * 3600 * 1000;
export function regler({ ttl } = {}) { if (ttl != null) ttlCache = ttl; }

const attendre = (ms) => new Promise((r) => setTimeout(r, ms));

// ─── Rythme par hôte ─────────────────────────────────────────────────────────
const prochainCreneau = new Map();
async function creneau(hote) {
  const maintenant = Date.now();
  const t = Math.max(maintenant, prochainCreneau.get(hote) ?? 0);
  prochainCreneau.set(hote, t + INTERVALLE_MS);
  if (t > maintenant) await attendre(t - maintenant);
}

// ─── Hôtes bloqués (anti-bot détecté) : plus aucune requête ensuite ─────────
export const hotesBloques = new Map();

export function detecterAntiBot(statut, entetes, corps = "") {
  const h = (k) => entetes[k] ?? "";
  const debut = corps.slice(0, 20000);
  if (h("cf-mitigated") === "challenge") return "Cloudflare (challenge)";
  if (/cf-chl|challenge-platform|Just a moment\.\.\./i.test(debut) && /cloudflare/i.test(h("server"))) return "Cloudflare (challenge)";
  if (h("x-datadome") || /captcha-delivery\.com|datadome/i.test(debut)) return "DataDome";
  if (/px-captcha|perimeterx|_pxCaptcha/i.test(debut)) return "PerimeterX";
  if (h("x-kpsdk-ct") || /kpsdk/i.test(debut)) return "Kasada";
  if (/AkamaiGHost/i.test(h("server")) && statut === 403) return "Akamai";
  if (/sec-if-cpt-container|_abck|bm-verify/i.test(debut) && statut >= 400) return "Akamai Bot Manager";
  if (/Incapsula|_Incapsula_Resource|imperva/i.test(debut)) return "Imperva";
  if (/g-recaptcha|hcaptcha\.com|cf-turnstile/i.test(debut) && statut >= 400) return "captcha";
  if (statut === 403 && /cloudflare/i.test(h("server"))) return "Cloudflare (403)";
  if (statut === 403) return "403 Forbidden";
  return null;
}

// ─── Cache disque ────────────────────────────────────────────────────────────
const cle = (url) => crypto.createHash("sha1").update(url).digest("hex");
async function lireCache(url) {
  try {
    const e = JSON.parse(await fs.readFile(path.join(DOSSIER_CACHE, cle(url) + ".json"), "utf8"));
    if (Date.now() - e.le < ttlCache) return e;
  } catch {}
  return null;
}
async function ecrireCache(url, rep) {
  await fs.mkdir(DOSSIER_CACHE, { recursive: true });
  await fs.writeFile(path.join(DOSSIER_CACHE, cle(url) + ".json"), JSON.stringify({ ...rep, le: Date.now() }));
}

async function lireCorps(r) {
  const lecteur = r.body?.getReader();
  if (!lecteur) return "";
  const morceaux = [];
  let total = 0;
  while (true) {
    const { done, value } = await lecteur.read();
    if (done) break;
    total += value.length;
    morceaux.push(value);
    if (total > TAILLE_MAX) { await lecteur.cancel(); break; }
  }
  return Buffer.concat(morceaux).toString("utf8");
}

const ENTETES_GARDES = ["content-type", "server", "cf-mitigated", "x-datadome", "x-kpsdk-ct", "x-wp-total", "x-wp-totalpages", "retry-after", "x-shopid", "x-shopify-stage", "powered-by", "x-powered-by", "link"];

/**
 * GET poli. Renvoie { url, urlFinale, statut, entetes, corps, antiBot, erreur, depuisCache }.
 * Ne lève jamais : les erreurs réseau sont dans `erreur`.
 */
export async function obtenir(url, { accept = "*/*", cache = true } = {}) {
  if (cache) {
    const c = await lireCache(url);
    if (c) return { ...c, depuisCache: true };
  }
  const hote = new URL(url).host;
  if (hotesBloques.has(hote)) return { url, statut: 0, entetes: {}, corps: "", antiBot: hotesBloques.get(hote), erreur: "hôte bloqué précédemment" };

  let derniere;
  for (let essai = 0; essai < 3; essai++) {
    await creneau(hote);
    try {
      const r = await fetch(url, {
        headers: { "User-Agent": UA, Accept: accept, "Accept-Language": "fr-FR,fr;q=0.9,en;q=0.8" },
        redirect: "follow",
        signal: AbortSignal.timeout(DELAI_MS),
      });
      const entetes = {};
      for (const k of ENTETES_GARDES) { const v = r.headers.get(k); if (v) entetes[k] = v; }
      const corps = await lireCorps(r);
      const antiBot = r.ok ? null : detecterAntiBot(r.status, entetes, corps);
      const rep = { url, urlFinale: r.url, statut: r.status, entetes, corps, antiBot, erreur: null };
      if (antiBot && antiBot !== "403 Forbidden") hotesBloques.set(new URL(r.url).host, antiBot);
      // Reprise sur 429 / 5xx (sauf anti-bot), avec Retry-After plafonné.
      if ((r.status === 429 || r.status >= 500) && !antiBot && essai < 2) {
        const ra = Number(entetes["retry-after"]);
        // 429 : Shopify limite par adresse IP sur toutes ses boutiques à la fois → on attend franchement.
        await attendre(Math.min(Number.isFinite(ra) ? ra * 1000 : 0, 60000) || (r.status === 429 ? [15000, 45000] : [2000, 5000])[essai]);
        derniere = rep;
        continue;
      }
      // On ne met jamais en cache un refus ou une erreur temporaire : on veut pouvoir réessayer plus tard.
      if (cache && !antiBot && r.status !== 429 && r.status < 500) await ecrireCache(url, rep);
      return rep;
    } catch (e) {
      derniere = { url, statut: 0, entetes: {}, corps: "", antiBot: null, erreur: e.name === "TimeoutError" ? "délai dépassé" : (e.cause?.code || e.message) };
      if (essai < 2) await attendre([2000, 5000][essai]);
    }
  }
  return derniere;
}

export async function obtenirJSON(url, opts) {
  const r = await obtenir(url, { accept: "application/json", ...opts });
  let json = null;
  if (r.statut === 200) { try { json = JSON.parse(r.corps); } catch {} }
  return { ...r, json };
}

// ─── robots.txt ──────────────────────────────────────────────────────────────
export function analyserRobots(texte) {
  const groupes = [];
  let courant = null, dernierEtaitAgent = false;
  const sitemaps = [];
  for (const brute of texte.split(/\r?\n/)) {
    const ligne = brute.replace(/#.*/, "").trim();
    const m = ligne.match(/^([A-Za-z-]+)\s*:\s*(.*)$/);
    if (!m) continue;
    const champ = m[1].toLowerCase(), valeur = m[2].trim();
    if (champ === "sitemap") { sitemaps.push(valeur); continue; }
    if (champ === "user-agent") {
      if (!dernierEtaitAgent) { courant = { agents: [], regles: [], delai: null }; groupes.push(courant); }
      courant.agents.push(valeur.toLowerCase());
      dernierEtaitAgent = true;
      continue;
    }
    dernierEtaitAgent = false;
    if (!courant) continue;
    if (champ === "allow" || champ === "disallow") courant.regles.push({ permis: champ === "allow", motif: valeur });
    if (champ === "crawl-delay") courant.delai = Number(valeur) || null;
  }
  const pour = (agent) => {
    const g = groupes.filter((g) => g.agents.some((a) => a !== "*" && agent.includes(a)));
    if (g.length) return { regles: g.flatMap((x) => x.regles), delai: g.find((x) => x.delai)?.delai ?? null, agent: "reworkbot" };
    const e = groupes.filter((g) => g.agents.includes("*"));
    return { regles: e.flatMap((x) => x.regles), delai: e.find((x) => x.delai)?.delai ?? null, agent: "*" };
  };
  return { groupes, sitemaps, ...pour("reworkbot") };
}

function motifVersRegex(motif) {
  const fin = motif.endsWith("$");
  const corps = (fin ? motif.slice(0, -1) : motif).replace(/[.+?^{}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
  return new RegExp("^" + corps + (fin ? "$" : ""));
}

/** Plus long motif gagnant ; égalité → Allow. Motif vide = sans effet. */
export function permis(robots, chemin) {
  if (!robots) return true;
  if (robots.refuseTout) return false;
  let meilleur = null;
  for (const r of robots.regles) {
    if (!r.motif) continue;
    if (motifVersRegex(r.motif).test(chemin)) {
      if (!meilleur || r.motif.length > meilleur.motif.length || (r.motif.length === meilleur.motif.length && r.permis)) meilleur = r;
    }
  }
  return meilleur ? meilleur.permis : true;
}

const robotsParOrigine = new Map();
/** robots.txt de l'origine (mis en cache en mémoire et sur disque). */
export async function robotsDe(origine) {
  if (robotsParOrigine.has(origine)) return robotsParOrigine.get(origine);
  const p = (async () => {
    const r = await obtenir(origine + "/robots.txt", { accept: "text/plain" });
    if (r.antiBot && r.antiBot !== "403 Forbidden") return { refuseTout: true, raison: `robots.txt derrière ${r.antiBot}`, regles: [], sitemaps: [], antiBot: r.antiBot };
    if (r.statut >= 200 && r.statut < 300 && !/<html/i.test(r.corps.slice(0, 500))) return { ...analyserRobots(r.corps), statut: r.statut };
    if (r.statut >= 400 && r.statut < 500) return { regles: [], sitemaps: [], statut: r.statut, absent: true };
    return { refuseTout: true, raison: r.erreur || `robots.txt HTTP ${r.statut}`, regles: [], sitemaps: [], statut: r.statut };
  })();
  robotsParOrigine.set(origine, p);
  return p;
}

/** GET seulement si robots.txt l'autorise. */
export async function obtenirSiPermis(url, opts) {
  const u = new URL(url);
  const robots = await robotsDe(u.origin);
  if (!permis(robots, u.pathname + u.search)) return { url, statut: 0, entetes: {}, corps: "", refuseParRobots: true, erreur: "interdit par robots.txt" };
  return obtenir(url, opts);
}
export async function obtenirJSONSiPermis(url, opts) {
  const r = await obtenirSiPermis(url, { accept: "application/json", ...opts });
  let json = null;
  if (r.statut === 200) { try { json = JSON.parse(r.corps); } catch {} }
  return { ...r, json };
}

// ─── Images (octets) ─────────────────────────────────────────────────────────
const DOSSIER_IMAGES = path.join(RACINE, "data/catalogue/.cache/images");

/** Version légère d'une image quand le CDN sait la redimensionner (Shopify, Salesforce) : on ne télécharge jamais la HD. */
export function urlLegere(src, largeur = 400) {
  try {
    const u = new URL(src, "https://x.invalid");
    if (/cdn\.shopify\.com|\/cdn\/shop\//.test(u.href)) { u.searchParams.set("width", String(largeur)); return u.href; }
    if (/demandware\.static|\/dw\/image\//.test(u.href)) { u.searchParams.set("sw", String(largeur)); u.searchParams.delete("sh"); return u.href; }
    return u.href;
  } catch { return src; }
}

/** Télécharge une image (même rythme et même User-Agent que le reste), mise en cache disque. Renvoie un Buffer ou null. */
export async function obtenirImage(src) {
  const url = urlLegere(src);
  const fichier = path.join(DOSSIER_IMAGES, cle(url));
  try { return await fs.readFile(fichier); } catch {}
  const u = new URL(url);
  if (hotesBloques.has(u.host)) return null;
  const robots = await robotsDe(u.origin);
  if (!permis(robots, u.pathname)) return null;
  await creneau(u.host);
  try {
    const r = await fetch(url, { headers: { "User-Agent": UA, Accept: "image/webp,image/*" }, signal: AbortSignal.timeout(DELAI_MS) });
    if (!r.ok) return null;
    const buf = Buffer.from(await r.arrayBuffer());
    await fs.mkdir(DOSSIER_IMAGES, { recursive: true });
    await fs.writeFile(fichier, buf);
    return buf;
  } catch { return null; }
}

/** Pool de tâches à concurrence fixe. */
export async function pool(elements, n, fn) {
  const resultats = new Array(elements.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, elements.length) }, async () => {
    while (i < elements.length) { const k = i++; resultats[k] = await fn(elements[k], k); }
  }));
  return resultats;
}

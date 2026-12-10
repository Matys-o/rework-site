// Métadonnées de chaque page : titre, description, image de partage, JSON-LD.
// Partagé par le prérendu (scripts/prerendu.mjs : balises écrites dans le HTML de chaque route, lisibles sans JavaScript),
// la Pages Function de /index (filtre ?domaine=) et le navigateur (useMeta : mise à jour pendant la navigation interne).
import {
  DOMAINES,
  MARQUES,
  type DomaineId,
  type Marque,
} from "../data/brands";
import { triosPublies, type Trio } from "../data/trios";
import { TENUES_PUBLIEES, fourchette, lienTenue, type Tenue } from "../data/dressing";
import { selectionCourante } from "../data/selections";
import { LISTE_UNIVERS, NB_UNIVERS, STATS } from "../data/archive";
import { ARTISTES, GENRES, SORTIES, lienArtiste, lienGenre, lienSortie } from "../data/musique";
import { metaArtiste, metaGenre, metaMusique, metaSortie } from "./metaMusique";
import { lienMarque } from "./liens";
import {
  IMAGE_PARTAGE,
  IMAGE_PARTAGE_ALT,
  NOM_SITE,
  SITE_URL,
  absolue,
} from "./site";

export type Meta = {
  titre: string;
  description: string;
  /** Chemin canonique (avec ?domaine= pour un filtre de l'index) */
  chemin: string;
  image: string;
  imageAlt: string;
  /** Dimensions de l'image (1200 × 630 pour les images générées) */
  imageLargeur: number;
  imageHauteur: number;
  type: "website" | "article";
  jsonLd: Record<string, unknown>[];
  /** Contenu minimal pour les robots sans JavaScript (<noscript>) */
  resume: string;
};

const LONGUEUR_MIN = 140;
const LONGUEUR_MAX = 160;

/** Compléments génériques, du plus long au plus court, pour atteindre 140 caractères sans couper de phrase */
const COMPLEMENTS = [
  "Rework : des marques et des films à découvrir, mis à jour chaque semaine. Gratuit, sans inscription.",
  "Marques et films à découvrir, mis à jour chaque semaine.",
  "Gratuit, sans inscription.",
  "Mis à jour chaque semaine.",
];

/**
 * Description entre 140 et 160 caractères. Trop courte : on ajoute les `suites` puis les compléments, chacun en entier
 * et seulement s'il tient sous 160. Trop longue : coupée au mot (…).
 */
export function ajuster(texte: string, ...suites: string[]) {
  let t = texte.trim();
  for (const s of [...suites, ...COMPLEMENTS]
    .map((x) => x.trim())
    .filter(Boolean)) {
    if (t.length >= LONGUEUR_MIN) break;
    if (t.length + 1 + s.length <= LONGUEUR_MAX) t = `${t} ${s}`;
  }
  if (t.length <= LONGUEUR_MAX) return t;
  const coupe = t.slice(0, LONGUEUR_MAX - 1);
  return `${coupe.slice(0, coupe.lastIndexOf(" ")).replace(/[\s,;:.—–-]+$/, "")}…`;
}

const ORGANISATION = {
  "@type": "Organization",
  name: NOM_SITE,
  url: SITE_URL,
  logo: absolue("/icons/icon-512.png"),
};

export const base = (
  m: Omit<
    Meta,
    "image" | "imageAlt" | "imageLargeur" | "imageHauteur" | "type" | "jsonLd"
  > &
    Partial<Meta>,
): Meta => ({
  image: IMAGE_PARTAGE,
  imageAlt: IMAGE_PARTAGE_ALT,
  imageLargeur: 1200,
  imageHauteur: 630,
  type: "website",
  jsonLd: [],
  ...m,
});

/** Image de partage d'une fiche : copie JPEG 1200 × 630 générée au build depuis la photo locale (pas pour les vidéos) */
export const aImagePartage = (m: Marque) =>
  !!m.image && m.image.startsWith("/images/") && !m.video;
export const imagePartageFiche = (m: Marque) => `/og/fiches/${m.slug}.jpg`;

// ── Pages ────────────────────────────────────────────────

export function metaAccueil(): Meta {
  return base({
    titre: `rework° — ${STATS.total} références à découvrir`,
    description: ajuster(
      `${STATS.total} références à découvrir en ${NB_UNIVERS} univers : ${LISTE_UNIVERS}. Pour chaque entrée : ce qu'elle est, d'où elle vient, et le lien pour aller plus loin.`,
      "Et trois fois par semaine, un trio : un film relié à deux marques.",
    ),
    chemin: "/",
    jsonLd: [
      {
        "@context": "https://schema.org",
        "@type": "WebSite",
        name: NOM_SITE,
        alternateName: "Rework",
        url: `${SITE_URL}/`,
        inLanguage: "fr-FR",
        description: `${STATS.total} références à découvrir : ${LISTE_UNIVERS}.`,
        publisher: ORGANISATION,
        potentialAction: {
          "@type": "SearchAction",
          target: {
            "@type": "EntryPoint",
            urlTemplate: `${SITE_URL}/index?q={search_term_string}`,
          },
          "query-input": "required name=search_term_string",
        },
      },
    ],
    resume: `${STATS.total} références à découvrir : ${LISTE_UNIVERS}.`,
  });
}

export function metaIndex(domaine?: DomaineId | null): Meta {
  const d = domaine ? DOMAINES[domaine] : null;
  const titre = d
    ? `${d.nom} — ${d.entrees} entrées | ${NOM_SITE}`
    : `Toutes les marques — ${STATS.marques} marques | ${NOM_SITE}`;
  const description = d
    ? ajuster(
        `${d.nom} : ${d.entrees} entrées sur Rework. ${d.description}`,
        d.id === "film"
          ? "Le top 50 Letterboxd, classé par rang, avec réalisation, pays et année."
          : "Cherchez par nom, ville ou catégorie, triez par date d'ajout ou par nom.",
      )
    : ajuster(
        `Les ${STATS.marques} marques de Rework : mode, design, tech et digital. Les films ont leur propre page.`,
        "Cherchez par nom, ville ou catégorie, ou choisissez un univers.",
      );
  const chemin = d ? `/index?domaine=${d.id}` : "/index";
  return base({
    titre,
    description,
    chemin,
    jsonLd: [
      {
        "@context": "https://schema.org",
        "@type": "CollectionPage",
        name: titre.replace(` | ${NOM_SITE}`, ""),
        description,
        url: absolue(chemin),
        inLanguage: "fr-FR",
        isPartOf: { "@type": "WebSite", name: NOM_SITE, url: `${SITE_URL}/` },
        mainEntity: {
          "@type": "ItemList",
          numberOfItems: d ? d.entrees : STATS.marques,
        },
      },
    ],
    resume: description,
  });
}

export function metaFiche(m: Marque): Meta {
  const d = DOMAINES[m.domaine];
  const film = m.domaine === "film";
  const titre = `${m.nom} — ${d.nom}${m.annee ? `, ${m.annee}` : ""} | ${NOM_SITE}`;
  const contexte = film
    ? `Film de ${m.realisation}${m.origine ? ` (${m.origine}` : " ("}${m.annee ? `, ${m.annee})` : ")"}${m.rang ? `, n°${m.rang} du top Letterboxd` : ""}.`
    : `${m.nom} : ${[d.nom.toLowerCase(), m.etiquette.toLowerCase(), m.origine].filter(Boolean).join(", ")}${m.annee ? `, depuis ${m.annee}` : ""}.`;
  const cote = `Fiche ${m.cote} sur Rework.`;
  const description = m.description
    ? ajuster(m.description, contexte, cote)
    : ajuster(contexte, cote);
  const image = aImagePartage(m) ? imagePartageFiche(m) : IMAGE_PARTAGE;
  const url = absolue(lienMarque(m.slug));

  const ld: Record<string, unknown> = film
    ? {
        "@context": "https://schema.org",
        "@type": "Movie",
        name: m.nom,
        ...(m.titreOriginal &&
          m.titreOriginal !== m.nom && { alternateName: m.titreOriginal }),
        url,
        ...(m.url && { sameAs: [m.url] }),
        description: m.description,
        image: absolue(image),
        ...(m.annee && { dateCreated: String(m.annee) }),
        ...(m.origine && {
          countryOfOrigin: { "@type": "Country", name: m.origine },
        }),
        ...(m.etiquette && { genre: m.etiquette }),
        ...(m.realisation && {
          director: m.realisation
            .split(/,\s*/)
            .map((name) => ({ "@type": "Person", name })),
        }),
      }
    : {
        "@context": "https://schema.org",
        "@type": ["Organization", "Brand"],
        name: m.nom,
        url,
        ...(m.url && { sameAs: [m.url] }),
        description: m.description,
        image: absolue(image),
        ...(m.annee && { foundingDate: String(m.annee) }),
        ...(m.origine && {
          foundingLocation: { "@type": "Place", name: m.origine },
        }),
        ...(m.etiquette && { keywords: `${d.nom}, ${m.etiquette}` }),
      };

  return base({
    titre,
    description,
    chemin: lienMarque(m.slug),
    image,
    imageAlt: aImagePartage(m)
      ? `${m.nom}${film ? `, film de ${m.realisation}` : ` — ${d.nom}`}`
      : IMAGE_PARTAGE_ALT,
    type: "article",
    jsonLd: [ld],
    resume: `${m.nom} — ${d.nom}${m.annee ? `, ${m.annee}` : ""}. ${m.description}`,
  });
}

export function metaRew(): Meta {
  const texte =
    "REW, le curateur culturel de rework° : dites-lui ce que vous aimez, il cherche dans l'archive des marques, des films et de la musique à découvrir.";
  return base({ titre: `REW — votre curateur culturel | ${NOM_SITE}`, description: ajuster(texte), chemin: "/rew", resume: texte });
}

export function metaDressing(): Meta {
  const s = selectionCourante();
  return base({
    titre: `Dressing — tenues et pièces à tous les budgets | ${NOM_SITE}`,
    description: ajuster(
      "Des tenues repérées sur Pinterest et Cosmos, recomposées avec les marques de l'archive rework°. Choisis ton budget pièce par pièce, du € au €€€.",
    ),
    chemin: "/dressing",
    resume: `${TENUES_PUBLIEES.length} tenues, et où trouver chaque pièce à ton budget.${s ? ` Sélection de la semaine : ${s.theme}.` : ""}`,
  });
}

export function metaTenue(t: Tenue): Meta {
  const f = fourchette(t);
  return base({
    titre: `${t.style} — tenue ${t.genre} du Dressing | ${NOM_SITE}`,
    description: ajuster(
      `${t.phrase} ${t.pieces.map((p) => p.description).join(", ")}. De ${f.min} € à ${f.max} €, budget au choix pour chaque pièce.`,
    ),
    chemin: lienTenue(t.slug),
    image: t.image ? `/og/dressing/${t.slug}.jpg` : IMAGE_PARTAGE,
    imageAlt: t.image ? `Tenue ${t.style}` : IMAGE_PARTAGE_ALT,
    type: "article",
    resume: `${t.phrase} De ${f.min} € à ${f.max} €.`,
  });
}

export function metaSelections(): Meta {
  return base({
    titre: `Les sélections de la semaine — Dressing | ${NOM_SITE}`,
    description: ajuster(
      "Chaque semaine, six à huit pièces autour d'un thème de saison, de marques différentes et à tous les budgets, vérifiées sur les sites officiels.",
    ),
    chemin: "/dressing/selections",
    resume: "Six à huit pièces par semaine, à tous les budgets.",
  });
}

export function metaCatalogue(): Meta {
  return base({
    titre: `Catalogue — les pièces des marques de l'archive | ${NOM_SITE}`,
    description: ajuster(
      "Les pièces des marques mode de l'archive au même endroit : plus de 23 000 vêtements, chaussures et accessoires à filtrer par couleur, taille, catégorie et prix.",
    ),
    chemin: "/catalogue",
    resume: "Le catalogue des pièces des marques mode, relevé chaque nuit.",
  });
}

export function metaManifeste(): Meta {
  return base({
    titre: `À propos — Rework, c'est quoi ? | ${NOM_SITE}`,
    description: ajuster(
      "Rework, c'est une sélection de marques et de films : mode, design, tech, digital et cinéma. Pour chaque entrée : ce qu'elle fait, d'où elle vient, et son site.",
    ),
    chemin: "/manifeste",
    resume:
      "Une sélection de marques et de films, mise à jour chaque semaine. Gratuit, sans inscription.",
  });
}

export function metaTrios(): Meta {
  return base({
    titre: `Les trios — un film, deux marques | ${NOM_SITE}`,
    description: ajuster(
      "Trois fois par semaine, le lundi, le jeudi et le samedi, Rework relie un film à deux marques, et explique le lien entre chaque entrée.",
      "L'archive des trios.",
    ),
    chemin: "/trios",
    resume:
      "Le lundi, le jeudi et le samedi : un film relié à deux marques.",
  });
}

export function metaConfidentialite(): Meta {
  return base({
    titre: `Confidentialité — la lettre de rework° | ${NOM_SITE}`,
    description: ajuster(
      "Ce que Rework garde quand vous vous inscrivez à la lettre : votre e-mail, rien d'autre. À quoi il sert, où il est hébergé (Brevo, en UE) et comment se désinscrire.",
    ),
    chemin: "/confidentialite",
    resume:
      "Seul votre e-mail est conservé, pour vous envoyer la lettre du lundi. Hébergé chez Brevo, en Union européenne. Désinscription en un clic.",
  });
}

export function metaInscriptionConfirmee(): Meta {
  return base({
    titre: `Inscription confirmée | ${NOM_SITE}`,
    description: ajuster(
      "C'est confirmé : la lettre de Rework arrivera chaque lundi, avec les trios de la semaine et les nouvelles entrées.",
    ),
    chemin: "/inscription-confirmee",
    resume: "C'est confirmé : la lettre de Rework arrivera chaque lundi.",
  });
}

export const lienTrio = (t: Trio) => `/trios/${t.id}`;

export function metaTrio(t: Trio): Meta {
  const [a, b, c] = t.items;
  const titre = `${t.titre} — trio du ${t.jour}, semaine ${t.numero} | ${NOM_SITE}`;
  const image = aImagePartage(a) ? imagePartageFiche(a) : IMAGE_PARTAGE;
  return base({
    titre,
    description: ajuster(
      `${t.intro} ${a.nom} → ${b.nom} → ${c.nom}.`,
      `Le trio du ${t.jour}, semaine ${t.numero}, sur Rework : un film relié à deux marques.`,
    ),
    chemin: lienTrio(t),
    image,
    imageAlt:
      image === IMAGE_PARTAGE
        ? IMAGE_PARTAGE_ALT
        : `${a.nom}, film de ${a.realisation}`,
    type: "article",
    jsonLd: [
      {
        "@context": "https://schema.org",
        "@type": "ItemList",
        name: t.titre,
        description: t.intro,
        url: absolue(lienTrio(t)),
        itemListElement: t.items.map((m, i) => ({
          "@type": "ListItem",
          position: i + 1,
          name: m.nom,
          url: absolue(lienMarque(m.slug)),
        })),
      },
    ],
    resume: `${t.titre}. ${t.intro} ${a.nom} → ${b.nom} → ${c.nom}. ${t.liens.join(" ")}`,
  });
}

// ── Balises HTML ─────────────────────────────────────────

const echapper = (s: string) =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/** Balises propres à la page, à poser dans le <head> (entre les marqueurs <!--meta:debut--> et <!--meta:fin-->) */
export function balisesHtml(meta: Meta) {
  const url = absolue(meta.chemin);
  const image = absolue(meta.image);
  const e = echapper;
  return [
    `<title>${e(meta.titre)}</title>`,
    `<meta name="description" content="${e(meta.description)}" />`,
    `<link rel="canonical" href="${e(url)}" />`,
    `<meta property="og:title" content="${e(meta.titre)}" />`,
    `<meta property="og:description" content="${e(meta.description)}" />`,
    `<meta property="og:url" content="${e(url)}" />`,
    `<meta property="og:type" content="${meta.type}" />`,
    `<meta property="og:site_name" content="${NOM_SITE}" />`,
    `<meta property="og:locale" content="fr_FR" />`,
    `<meta property="og:image" content="${e(image)}" />`,
    `<meta property="og:image:width" content="${meta.imageLargeur}" />`,
    `<meta property="og:image:height" content="${meta.imageHauteur}" />`,
    `<meta property="og:image:alt" content="${e(meta.imageAlt)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${e(meta.titre)}" />`,
    `<meta name="twitter:description" content="${e(meta.description)}" />`,
    `<meta name="twitter:image" content="${e(image)}" />`,
    `<meta name="twitter:image:alt" content="${e(meta.imageAlt)}" />`,
    ...meta.jsonLd.map(
      (ld) =>
        `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script>`,
    ),
  ].join("\n    ");
}

/** Contenu <noscript> : titre et résumé lisibles sans JavaScript */
export const noscriptHtml = (meta: Meta) =>
  `<noscript><h1>${echapper(meta.titre)}</h1><p>${echapper(meta.resume)}</p></noscript>`;

// ── Routes prérendues ────────────────────────────────────

export type RoutePrerendue = { chemin: string; meta: Meta };

/** Toutes les routes à prérendre au build (trios : seulement ceux déjà publiés à la date du build) */
export function routesPrerendues(date = new Date()): RoutePrerendue[] {
  const publies = triosPublies(date);
  return [
    { chemin: "/", meta: metaAccueil() },
    { chemin: "/index", meta: metaIndex() },
    { chemin: "/manifeste", meta: metaManifeste() },
    { chemin: "/trios", meta: metaTrios() },
    { chemin: "/confidentialite", meta: metaConfidentialite() },
    { chemin: "/rew", meta: metaRew() },
    { chemin: "/catalogue", meta: metaCatalogue() },
    { chemin: "/dressing", meta: metaDressing() },
    { chemin: "/dressing/selections", meta: metaSelections() },
    ...TENUES_PUBLIEES.map((t) => ({ chemin: lienTenue(t.slug), meta: metaTenue(t) })),
    ...(["accueil", "artistes", "albums", "genres"] as const).map((o) => {
      const meta = metaMusique(o);
      return { chemin: meta.chemin, meta };
    }),
    ...ARTISTES.map((a) => ({ chemin: lienArtiste(a.slug), meta: metaArtiste(a) })),
    ...SORTIES.map((s) => ({ chemin: lienSortie(s.slug), meta: metaSortie(s) })),
    ...GENRES.map((g) => ({ chemin: lienGenre(g.slug), meta: metaGenre(g) })),
    ...publies.map((t) => ({ chemin: lienTrio(t), meta: metaTrio(t) })),
    ...MARQUES.map((m) => ({ chemin: lienMarque(m.slug), meta: metaFiche(m) })),
  ];
}

/** Page 404 (dist/404.html) : jamais indexée, absente du sitemap */
export function metaIntrouvable(): Meta {
  return base({
    titre: `Page introuvable | ${NOM_SITE}`,
    description: ajuster(
      "Cette page n'est pas dans l'archive de Rework : l'adresse n'existe pas ou a changé. Cherchez une marque, un film ou un artiste, ou repartez de l'accueil.",
    ),
    chemin: "/404",
    resume: "Cette page n'est pas dans l'archive. Retour à l'accueil : /",
  });
}

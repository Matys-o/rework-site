import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { MARQUES } from "../data/brands";
import type { ReponseArticles } from "../lib/catalogue/types";
import { cn } from "../lib/cn";
import { Bouton } from "./Bouton";
import { Icone } from "./Icone";
import {
  TiroirFiltres,
  type OptionTiroir,
  type SectionTiroir,
} from "./TiroirFiltres";

/**
 * Aperçu PROVISOIRE (développement uniquement) des articles normalisés en local, avec filtres.
 * Lit /__apercu-catalogue.json servi par le plugin Vite scripts/catalogue/vite-apercu.mjs (filtrage côté serveur).
 * Les filtres vivent dans l'URL (?marque=20&prix=100-250…), comme sur la page Marques.
 * Remplacé par la vraie page catalogue (maquette Figma) en phase 4.
 */

type ArticleApercu = {
  id: string;
  brandId: number;
  nom: string;
  url: string;
  categorie: string;
  genre: string | null;
  prixEUR: number | null;
  famille: string | null;
  image: string | null;
};

type Reponse = {
  total: number;
  page: number;
  parPage: number;
  comptes: Record<string, Record<string, number>>;
  articles: ArticleApercu[];
};

const DIMENSIONS = [
  "marque",
  "categorie",
  "couleur",
  "taille",
  "genre",
  "prix",
] as const;
type Dimension = (typeof DIMENSIONS)[number];

const TITRES: Record<Dimension, string> = {
  marque: "Marque",
  categorie: "Catégorie",
  couleur: "Couleur",
  taille: "Taille",
  genre: "Genre",
  prix: "Prix",
};

const NOMS = new Map(MARQUES.map((m) => [String(m.id), m.nom]));
const EUROS = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});

const CATEGORIES = [
  "t-shirt",
  "chemise",
  "maille",
  "sweat",
  "veste",
  "manteau",
  "pantalon",
  "jean",
  "short",
  "jupe",
  "robe",
  "costume",
  "chaussures",
  "sneakers",
  "bottes",
  "sac",
  "casquette / bonnet",
  "lunettes",
  "bijoux",
  "accessoire",
  "lifestyle",
  "autre",
];

/** Familles de couleur de la normalisation (scripts/catalogue/lib/normes.mjs) et leur pastille. */
const COULEURS: OptionTiroir[] = [
  { id: "noir", label: "Noir", teinte: "#151515" },
  { id: "blanc", label: "Blanc", teinte: "#ffffff" },
  { id: "écru / crème", label: "Écru / crème", teinte: "#efe6d2" },
  { id: "gris", label: "Gris", teinte: "#9a9a96" },
  { id: "beige / sable", label: "Beige / sable", teinte: "#d6c3a0" },
  { id: "marron", label: "Marron", teinte: "#6b4a32" },
  { id: "camel", label: "Camel", teinte: "#b98a52" },
  { id: "kaki / olive", label: "Kaki / olive", teinte: "#6f6b3e" },
  { id: "vert", label: "Vert", teinte: "#3f8a4f" },
  { id: "bleu marine", label: "Bleu marine", teinte: "#1f2a4a" },
  { id: "bleu", label: "Bleu", teinte: "#2f5fb3" },
  { id: "bordeaux", label: "Bordeaux", teinte: "#6d1f2c" },
  { id: "rouge", label: "Rouge", teinte: "#c8322b" },
  { id: "rose", label: "Rose", teinte: "#e79bb4" },
  { id: "orange", label: "Orange", teinte: "#e7792b" },
  { id: "jaune", label: "Jaune", teinte: "#e9c536" },
  { id: "violet", label: "Violet", teinte: "#7a4bb0" },
  {
    id: "multicolore",
    label: "Multicolore",
    teinte: "conic-gradient(#c8322b,#e9c536,#3f8a4f,#2f5fb3,#7a4bb0,#c8322b)",
  },
  {
    id: "métal",
    label: "Métal",
    teinte: "linear-gradient(135deg,#8d8d8d,#e8e8e8,#8d8d8d)",
  },
];

const GENRES: OptionTiroir[] = [
  { id: "femme", label: "Femme" },
  { id: "homme", label: "Homme" },
  { id: "mixte", label: "Mixte" },
  { id: "enfant", label: "Enfant" },
];

const PRIX: OptionTiroir[] = [
  { id: "0-100", label: "Moins de 100 €" },
  { id: "100-250", label: "100 à 250 €" },
  { id: "250-500", label: "250 à 500 €" },
  { id: "500-1000", label: "500 à 1 000 €" },
  { id: "1000+", label: "Plus de 1 000 €" },
];

const TRIS = [
  { id: "", label: "Mélangé" },
  { id: "prix-asc", label: "Prix ↑" },
  { id: "prix-desc", label: "Prix ↓" },
];

const LETTRES = ["XXS", "XS", "S", "M", "L", "XL", "XXL", "XXXL", "TU"];
const nombre = (t: string) => parseFloat(t.replace(/^(EU|W)\s*/, "")) || 0;

/** Tailles présentes, regroupées : lettres, jean (W), européennes / numériques, autres. */
function groupesTailles(presentes: string[]) {
  const lettres = LETTRES.filter((t) => presentes.includes(t));
  const jean = presentes
    .filter((t) => /^W\d+/.test(t))
    .sort((a, b) => nombre(a) - nombre(b));
  const eu = presentes
    .filter((t) => /^(EU\s*)?\d+(\.\d+)?$/.test(t))
    .sort((a, b) => nombre(a) - nombre(b));
  const enfant = presentes
    .filter((t) => / (ans|mois)$/.test(t))
    .sort(
      (a, b) =>
        (a.endsWith("mois") ? 0 : 100) +
        parseFloat(a) -
        ((b.endsWith("mois") ? 0 : 100) + parseFloat(b)),
    );
  const autres = presentes.filter(
    (t) =>
      !lettres.includes(t) &&
      !jean.includes(t) &&
      !eu.includes(t) &&
      !enfant.includes(t),
  );
  const opt = (l: string[]) => l.map((t) => ({ id: t, label: t }));
  return [
    { titre: "Lettres", options: opt(lettres) },
    { titre: "Jean", options: opt(jean) },
    { titre: "Numériques et EU", options: opt(eu) },
    { titre: "Enfant", options: opt(enfant) },
    { titre: "Autres", options: opt(autres) },
  ].filter((g) => g.options.length);
}

/** En production : /api/articles (base D1), réponse ramenée au format de l'aperçu */
async function chargerApi(
  params: URLSearchParams,
  page: number,
  signal: AbortSignal,
): Promise<Reponse> {
  const q = new URLSearchParams();
  for (const d of ["marque", "categorie", "couleur", "taille", "genre", "q"])
    if (params.get(d)) q.set(d, params.get(d)!);
  // Tranches de prix → bornes prixMin / prixMax couvrant toutes les tranches choisies
  const tranches = (params.get("prix") ?? "").split(",").filter(Boolean);
  if (tranches.length) {
    const bornes = tranches.map((t) => {
      const [min, max] = t.replace("+", "-").split("-");
      return { min: Number(min) || 0, max: max ? Number(max) : Infinity };
    });
    const min = Math.min(...bornes.map((b) => b.min));
    const max = Math.max(...bornes.map((b) => b.max));
    if (min > 0) q.set("prixMin", String(min));
    if (Number.isFinite(max)) q.set("prixMax", String(max));
  }
  const tri = params.get("tri");
  if (tri === "prix-asc") q.set("tri", "prix");
  else if (tri === "prix-desc") q.set("tri", "prix-desc");
  q.set("page", String(page));
  const r = await fetch(`/api/articles?${q}`, { signal });
  if (!r.ok) throw r.status;
  const d = (await r.json()) as ReponseArticles;
  return {
    total: d.total,
    page: d.page,
    parPage: d.parPage,
    comptes: d.facettes,
    articles: d.articles.map((a) => ({
      id: a.id,
      brandId: a.brandId,
      nom: a.nom,
      url: a.url,
      categorie: a.categorie,
      genre: a.genre,
      prixEUR: a.prixEUR,
      famille: a.couleurs[0] ?? null,
      image: a.image,
    })),
  };
}

function libelle(dim: Dimension, v: string) {
  if (dim === "marque") return NOMS.get(v) ?? `#${v}`;
  const liste =
    dim === "couleur"
      ? COULEURS
      : dim === "genre"
        ? GENRES
        : dim === "prix"
          ? PRIX
          : null;
  return liste?.find((o) => o.id === v)?.label ?? v;
}

export function ApercuCatalogue() {
  const [params, setParams] = useSearchParams();
  const [donnees, setDonnees] = useState<Reponse | null>(null);
  const [erreur, setErreur] = useState(false);
  const [chargement, setChargement] = useState(false);
  const [filtresOuverts, setFiltresOuverts] = useState(false);
  const [saisie, setSaisie] = useState(params.get("q") ?? "");
  const [page, setPage] = useState(1);

  const selection = useMemo(
    () =>
      Object.fromEntries(
        DIMENSIONS.map((d) => [
          d,
          (params.get(d) ?? "").split(",").filter(Boolean),
        ]),
      ) as Record<Dimension, string[]>,
    [params],
  );
  const nbFiltres = DIMENSIONS.reduce((n, d) => n + selection[d].length, 0);
  const tri = params.get("tri") ?? "";
  const cle = params.toString();

  const majParam = (nom: string, valeur: string | null) =>
    setParams(
      (p) => {
        const s = new URLSearchParams(p);
        if (valeur) s.set(nom, valeur);
        else s.delete(nom);
        return s;
      },
      { replace: true, preventScrollReset: true },
    );

  // Recherche texte : appliquée 250 ms après la dernière frappe.
  useEffect(() => {
    const t = setTimeout(() => {
      if ((params.get("q") ?? "") !== saisie.trim())
        majParam("q", saisie.trim() || null);
    }, 250);
    return () => clearTimeout(t);
  }, [saisie]);

  // Nouveau jeu de filtres : on revient à la première page.
  useEffect(() => setPage(1), [cle]);

  useEffect(() => {
    const ctrl = new AbortController();
    const q = new URLSearchParams(params);
    q.set("page", String(page));
    setChargement(true);
    const requete = import.meta.env.DEV
      ? fetch(`/__apercu-catalogue.json?${q}`, { signal: ctrl.signal }).then(
          (r) =>
            r.ok ? (r.json() as Promise<Reponse>) : Promise.reject(r.status),
        )
      : chargerApi(params, page, ctrl.signal);
    requete
      .then((d: Reponse) => {
        // L'API renvoie une page à la fois : « Voir plus » ajoute la suite aux articles déjà affichés
        setDonnees((avant) =>
          !import.meta.env.DEV && page > 1 && avant
            ? { ...d, articles: [...avant.articles, ...d.articles] }
            : d,
        );
        setErreur(false);
        setChargement(false);
      })
      .catch((e) => {
        if (e?.name !== "AbortError") {
          setErreur(true);
          setChargement(false);
        }
      });
    return () => ctrl.abort();
  }, [cle, page]);

  const basculer = (dim: string, valeur: string) => {
    const actuel = selection[dim as Dimension] ?? [];
    const suivant = actuel.includes(valeur)
      ? actuel.filter((v) => v !== valeur)
      : [...actuel, valeur];
    majParam(dim, suivant.join(",") || null);
  };

  const effacer = () =>
    setParams(
      (p) => {
        const s = new URLSearchParams(p);
        DIMENSIONS.forEach((d) => s.delete(d));
        return s;
      },
      { replace: true, preventScrollReset: true },
    );

  const comptes = donnees?.comptes ?? {};
  const presentes = (dim: Dimension) => [
    ...new Set([...Object.keys(comptes[dim] ?? {}), ...selection[dim]]),
  ];

  const sections: SectionTiroir[] = [
    {
      cle: "marque",
      titre: TITRES.marque,
      groupes: [
        {
          options: presentes("marque")
            .map((id) => ({ id, label: NOMS.get(id) ?? `#${id}` }))
            .sort((a, b) => a.label.localeCompare(b.label, "fr")),
        },
      ],
    },
    {
      cle: "categorie",
      titre: TITRES.categorie,
      groupes: [
        {
          options: CATEGORIES.filter((c) =>
            presentes("categorie").includes(c),
          ).map((c) => ({ id: c, label: c })),
        },
      ],
    },
    {
      cle: "couleur",
      titre: TITRES.couleur,
      groupes: [{ options: COULEURS }],
      note: "Couleur indiquée par la marque, sinon teinte dominante de la photo.",
    },
    {
      cle: "taille",
      titre: TITRES.taille,
      groupes: groupesTailles(presentes("taille")),
      note: "Seules les tailles disponibles au dernier relevé comptent.",
    },
    { cle: "genre", titre: TITRES.genre, groupes: [{ options: GENRES }] },
    {
      cle: "prix",
      titre: TITRES.prix,
      groupes: [{ options: PRIX }],
      note: "Prix convertis en euros au taux BCE du jour du relevé.",
    },
  ];

  if (erreur && !donnees)
    return (
      <p className="t-cote-s text-graphite">
        {import.meta.env.DEV
          ? "Aperçu indisponible (serveur de développement requis)."
          : "Le catalogue est momentanément indisponible. Réessaie dans quelques minutes."}
      </p>
    );

  const total = donnees?.total ?? 0;

  return (
    <section aria-labelledby="apercu-titre">
      <p id="apercu-titre" className="t-cote-s mb-4 text-graphite">
        {import.meta.env.DEV
          ? "Aperçu provisoire · données locales de la phase 2"
          : "Version provisoire · prix relevés chez les marques, cliquer ouvre la pièce sur leur site"}
      </p>

      {/* Barre d'outils : recherche, filtres, tri */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <label className="verre-pill flex min-h-[54px] flex-1 items-center gap-3 rounded-pill px-5 md:max-w-[520px]">
          <Icone nom="recherche" taille={20} />
          <span className="sr-only">Chercher une pièce</span>
          <input
            type="search"
            value={saisie}
            onChange={(e) => setSaisie(e.target.value)}
            placeholder="Chercher une pièce : chemise, cardigan, jean…"
            className="t-cote-m w-full bg-transparent normal-case outline-none placeholder:text-graphite"
          />
        </label>

        <div className="flex flex-wrap items-center gap-2 md:gap-3">
          <button
            type="button"
            onClick={() => setFiltresOuverts(true)}
            aria-haspopup="dialog"
            className={cn(
              "inline-flex min-h-[54px] shrink-0 cursor-pointer items-center gap-2.5 rounded-pill py-[11px] pr-[18px] pl-4 transition-colors duration-240 ease-rw",
              nbFiltres
                ? "bg-encre text-papier"
                : "verre-pill text-encre hover:bg-blanc",
            )}
          >
            <Icone nom="filtres" taille={20} />
            <span className="t-cote-m">Filtres</span>
            {nbFiltres > 0 && (
              <span className="t-cote-s text-signal">{nbFiltres}</span>
            )}
          </button>

          <div
            role="group"
            aria-label="Tri"
            className="verre-pill flex rounded-pill p-[5px]"
          >
            {TRIS.map((t) => (
              <button
                key={t.id}
                type="button"
                aria-pressed={tri === t.id}
                onClick={() => majParam("tri", t.id || null)}
                className={cn(
                  "t-cote-s min-h-11 cursor-pointer rounded-pill px-4 transition-colors duration-240 ease-rw",
                  tri === t.id
                    ? "bg-encre text-papier"
                    : "text-encre hover:bg-blanc",
                )}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Filtres actifs, retirables un par un */}
      {nbFiltres > 0 && (
        <ul className="mt-4 flex flex-wrap items-center gap-2">
          {DIMENSIONS.flatMap((d) =>
            selection[d].map((v) => (
              <li key={d + v}>
                <button
                  type="button"
                  onClick={() => basculer(d, v)}
                  aria-label={`Retirer le filtre ${TITRES[d]} : ${libelle(d, v)}`}
                  className="t-cote-s inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-pill border border-encre bg-encre py-1.5 pr-2.5 pl-3.5 text-papier transition-colors duration-240 ease-rw hover:bg-carbone"
                >
                  <span className="text-papier/60">{TITRES[d]}</span>{" "}
                  {libelle(d, v)}
                  <Icone nom="fermer" taille={14} />
                </button>
              </li>
            )),
          )}
          <li>
            <button
              type="button"
              onClick={effacer}
              className="t-cote-s cursor-pointer px-2 underline underline-offset-4 hover:text-signal"
            >
              Tout effacer
            </button>
          </li>
        </ul>
      )}

      <p className="t-cote-s mt-6 mb-6 text-graphite" aria-live="polite">
        {donnees
          ? `${total.toLocaleString("fr-FR")} pièce${total > 1 ? "s" : ""}`
          : "Chargement…"}
        {chargement && donnees && " · mise à jour…"}
      </p>

      {donnees && total === 0 ? (
        <div className="flex flex-col items-start gap-4 py-10">
          <p className="text-encre">
            Aucune pièce ne correspond à ces filtres.
          </p>
          <Bouton type="contour" onClick={effacer}>
            Effacer les filtres
          </Bouton>
        </div>
      ) : (
        <ul
          className={cn(
            "grid grid-cols-2 gap-x-4 gap-y-8 transition-opacity sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6",
            chargement && "opacity-60",
          )}
        >
          {donnees?.articles.map((a) => (
            <li key={a.id}>
              <a
                href={a.url}
                target="_blank"
                rel="noopener noreferrer"
                className="group block"
              >
                <div className="aspect-[3/4] overflow-hidden rounded-2xl bg-blanc">
                  {a.image && (
                    <img
                      src={a.image}
                      alt=""
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  )}
                </div>
                <p className="t-cote-s mt-3 text-graphite">
                  {NOMS.get(String(a.brandId)) ?? `#${a.brandId}`} ·{" "}
                  {a.categorie}
                </p>
                <p className="mt-1 line-clamp-2 text-sm leading-snug text-encre">
                  {a.nom}
                </p>
                <p className="mt-1 text-sm font-semibold text-encre">
                  {a.prixEUR != null ? EUROS.format(a.prixEUR) : "—"}
                </p>
              </a>
            </li>
          ))}
        </ul>
      )}

      {donnees && donnees.articles.length < total && (
        <div className="mt-10 flex justify-center">
          <Bouton type="contour" onClick={() => setPage((p) => p + 1)}>
            {`Voir plus · ${(total - donnees.articles.length).toLocaleString("fr-FR")} restantes`}
          </Bouton>
        </div>
      )}

      <TiroirFiltres
        ouvert={filtresOuverts}
        onFermer={() => setFiltresOuverts(false)}
        sections={sections}
        selection={selection}
        comptes={comptes}
        voir={
          total === 0
            ? "Aucune pièce"
            : `Voir ${total.toLocaleString("fr-FR")} pièce${total > 1 ? "s" : ""}`
        }
        onBasculer={basculer}
        onEffacer={effacer}
      />
    </section>
  );
}

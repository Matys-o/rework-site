import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import { Bouton } from "../components/Bouton";
import { CarteArticle } from "../components/Catalogue/CarteArticle";
import { FicheArticle } from "../components/Catalogue/FicheArticle";
import { EnTetePage } from "../components/EnTetePage";
import { Filtre } from "../components/Filtre";
import { Footer } from "../components/Footer";
import { Conteneur } from "../components/Grille";
import { Icone } from "../components/Icone";
import { Nav } from "../components/Nav";
import { Recherche } from "../components/Recherche";
import { TiroirFiltres, type SectionTiroir } from "../components/TiroirFiltres";
import { MARQUES } from "../data/brands";
import {
  CATEGORIES,
  COULEURS,
  DISPO,
  GENRES,
  PRIX,
  bornesPrix,
  dateLongue,
  groupesTailles,
  libelleCategorie,
} from "../lib/catalogue/options";
import type {
  ArticleListe,
  ReponseArticles,
  ReponseVisuel,
} from "../lib/catalogue/types";
import {
  apercuPhoto,
  chercherParVecteur,
  prechargerVisuel,
  RECHERCHE_PHOTO_ACTIVE,
  vecteurPhoto,
} from "../lib/catalogue/visuel";
import { cn } from "../lib/cn";
import { metaCatalogue } from "../lib/meta";
import { defilerVers } from "../lib/mouvement";
import { useMeta } from "../lib/useMeta";

const META = metaCatalogue();

/** Filtres gardés dans l'URL : /catalogue?categorie=veste&couleur=noir,gris&taille=M&prix=100-250 */
const CLES = [
  "categorie",
  "couleur",
  "taille",
  "genre",
  "matiere",
  "marque",
  "prix",
  "dispo",
] as const;
type Cle = (typeof CLES)[number];

const TITRES: Record<Cle, string> = {
  categorie: "Catégorie",
  couleur: "Couleur",
  taille: "Taille",
  genre: "Genre",
  matiere: "Matière",
  marque: "Marque",
  prix: "Prix",
  dispo: "Disponibilité",
};

const TRIS = [
  { id: "pertinence", label: "mélangé" },
  { id: "prix", label: "prix ↑" },
  { id: "prix-desc", label: "prix ↓" },
  { id: "nouveau", label: "nouveautés" },
] as const;
type Tri = (typeof TRIS)[number]["id"];

const NOMS_MARQUES = new Map(MARQUES.map((m) => [String(m.id), m.nom]));
/** « 23 535 » avec une espace insécable classique (l'espace fine de toLocaleString manque à certaines polices) */
const nombre = (n: number) => n.toLocaleString("fr-FR").replace(/\u202f/g, "\u00a0");
/** Puces de catégorie au-dessus de la grille : les plus fournies (les autres sont dans le tiroir) */
const NB_PUCES = 9;

function libelle(cle: Cle, v: string) {
  if (cle === "marque") return NOMS_MARQUES.get(v) ?? v;
  if (cle === "categorie") return libelleCategorie(v);
  if (cle === "dispo") return "Disponible";
  const liste =
    cle === "couleur"
      ? COULEURS
      : cle === "genre"
        ? GENRES
        : cle === "prix"
          ? PRIX
          : null;
  return liste?.find((o) => o.id === v)?.label ?? v;
}

/**
 * Catalogue : les pièces des marques mode de l'archive, relevées chaque nuit sur leurs sites (docs/catalogue.md).
 * Mise en page de l'Index (maquette 1237:1019) : grand titre chiffré, recherche, puces de catégorie, pastilles
 * de couleur, filtres actifs retirables, tiroir de filtres complet. Les cartes ouvrent la fiche de la pièce
 * (?article= dans l'URL, partageable), qui renvoie au site de la marque pour le prix actuel.
 */
export default function Catalogue() {
  useMeta(META);
  const [params, setParams] = useSearchParams();
  const [saisie, setSaisie] = useState(() => params.get("q") ?? "");
  const [page, setPage] = useState(1);
  const [essai, setEssai] = useState(0);
  const [donnees, setDonnees] = useState<ReponseArticles | null>(null);
  const [articles, setArticles] = useState<ArticleListe[]>([]);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState(false);
  const [filtresOuverts, setFiltresOuverts] = useState(false);
  // Recherche par photo : vecteur calculé sur l'appareil, la photo elle-même n'est jamais envoyée
  const [photo, setPhoto] = useState<{
    apercu: string;
    vecteur: number[];
  } | null>(null);
  const [etatPhoto, setEtatPhoto] = useState<"repos" | "analyse" | "erreur">(
    "repos",
  );
  const [visuel, setVisuel] = useState<ReponseVisuel | null>(null);
  const champPhotoRef = useRef<HTMLInputElement>(null);
  const rechercheRef = useRef<HTMLDivElement>(null);
  const resultatsRef = useRef<HTMLElement>(null);

  const selection = useMemo(
    () =>
      Object.fromEntries(
        CLES.map((k) => [k, (params.get(k) ?? "").split(",").filter(Boolean)]),
      ) as Record<Cle, string[]>,
    [params],
  );
  const q = params.get("q") ?? "";
  const tri: Tri = TRIS.some((t) => t.id === params.get("tri"))
    ? (params.get("tri") as Tri)
    : "pertinence";
  const article = params.get("article");
  const nbFiltres = CLES.reduce((n, k) => n + selection[k].length, 0);

  // Clé de la requête : tout sauf la fiche ouverte (ouvrir une pièce ne recharge pas la grille)
  const cle = useMemo(() => {
    const p = new URLSearchParams(params);
    p.delete("article");
    return p.toString();
  }, [params]);

  const majParams = (modif: (p: URLSearchParams) => void) =>
    setParams(
      (p) => {
        const s = new URLSearchParams(p);
        modif(s);
        return s;
      },
      { replace: true, preventScrollReset: true },
    );
  const majParam = (nom: string, valeur: string | null) =>
    majParams((s) => (valeur ? s.set(nom, valeur) : s.delete(nom)));

  // Recherche : l'URL suit la saisie après 250 ms
  useEffect(() => {
    const t = setTimeout(() => {
      if (q !== saisie.trim()) majParam("q", saisie.trim() || null);
    }, 250);
    return () => clearTimeout(t);
  }, [saisie]);

  // Nouveau jeu de filtres : retour à la première page
  useEffect(() => setPage(1), [cle]);

  useEffect(() => {
    const ctrl = new AbortController();
    const r = new URLSearchParams();
    if (q) r.set("q", q);
    for (const k of CLES)
      if (k !== "prix" && selection[k].length) r.set(k, selection[k].join(","));
    const { prixMin, prixMax } = bornesPrix(selection.prix);
    if (prixMin) r.set("prixMin", String(prixMin));
    if (prixMax) r.set("prixMax", String(prixMax));
    if (tri !== "pertinence") r.set("tri", tri);
    r.set("page", String(page));
    setChargement(true);
    fetch(`/api/articles?${r}`, { signal: ctrl.signal })
      .then((res) =>
        res.ok
          ? (res.json() as Promise<ReponseArticles>)
          : Promise.reject(res.status),
      )
      .then((d) => {
        setDonnees(d);
        setArticles((avant) =>
          page > 1 ? [...avant, ...d.articles] : d.articles,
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
  }, [cle, page, essai]);

  const choisirPhoto = async (fichier: Blob | null | undefined) => {
    if (!RECHERCHE_PHOTO_ACTIVE || !fichier || !fichier.type.startsWith("image/"))
      return;
    setEtatPhoto("analyse");
    setVisuel(null);
    try {
      const [apercu, vecteur] = await Promise.all([
        apercuPhoto(fichier),
        vecteurPhoto(fichier),
      ]);
      setPhoto({ apercu, vecteur });
      setEtatPhoto("repos");
      requestAnimationFrame(() => defilerVers(resultatsRef.current, -110));
    } catch {
      setPhoto(null);
      setEtatPhoto("erreur");
    }
  };
  const retirerPhoto = () => {
    setPhoto(null);
    setVisuel(null);
    setEtatPhoto("repos");
  };

  // Coller une image (Ctrl+V) n'importe où sur la page lance la recherche par photo
  useEffect(() => {
    const coller = (e: ClipboardEvent) => {
      const image = [...(e.clipboardData?.files ?? [])].find((x) =>
        x.type.startsWith("image/"),
      );
      if (image) {
        e.preventDefault();
        void choisirPhoto(image);
      }
    };
    window.addEventListener("paste", coller);
    return () => window.removeEventListener("paste", coller);
  }, []);

  // Résultats visuels : relancés quand la photo ou les filtres changent
  useEffect(() => {
    if (!photo) return;
    const ctrl = new AbortController();
    const f: Record<string, string> = {};
    for (const k of CLES)
      if (k !== "prix" && selection[k].length) f[k] = selection[k].join(",");
    const { prixMin, prixMax } = bornesPrix(selection.prix);
    if (prixMin) f.prixMin = String(prixMin);
    if (prixMax) f.prixMax = String(prixMax);
    setVisuel(null);
    chercherParVecteur(photo.vecteur, f, ctrl.signal)
      .then(setVisuel)
      .catch((e) => {
        if (e?.name !== "AbortError") setEtatPhoto("erreur");
      });
    return () => ctrl.abort();
  }, [photo, cle]);

  const basculer = (k: Cle, v: string) => {
    const actuel = selection[k];
    const suivant = actuel.includes(v)
      ? actuel.filter((x) => x !== v)
      : [...actuel, v];
    majParam(k, suivant.join(",") || null);
  };
  const effacer = () => majParams((s) => CLES.forEach((k) => s.delete(k)));
  const ouvrir = (id: string | null) => majParam("article", id);

  const comptes = (donnees?.facettes ?? {}) as Record<
    string,
    Record<string, number>
  >;
  const presentes = (k: Cle) => [
    ...new Set([...Object.keys(comptes[k] ?? {}), ...selection[k]]),
  ];

  const sections: SectionTiroir[] = [
    {
      cle: "categorie",
      titre: TITRES.categorie,
      groupes: [
        {
          options: CATEGORIES.filter((c) =>
            presentes("categorie").includes(c),
          ).map((c) => ({
            id: c,
            label: libelleCategorie(c),
          })),
        },
      ],
      note: "Maison, livres et objets (lifestyle) n'apparaissent que si on les choisit.",
    },
    {
      cle: "genre",
      titre: TITRES.genre,
      groupes: [{ options: GENRES }],
      note: "Homme et Femme incluent les pièces mixtes.",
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
    {
      cle: "prix",
      titre: TITRES.prix,
      groupes: [{ options: PRIX }],
      note: "Prix convertis en euros au taux BCE du jour du relevé.",
    },
    {
      cle: "matiere",
      titre: TITRES.matiere,
      groupes: [
        {
          options: presentes("matiere")
            .sort(
              (a, b) =>
                (comptes.matiere?.[b] ?? 0) - (comptes.matiere?.[a] ?? 0),
            )
            .map((m) => ({ id: m, label: m })),
        },
      ],
    },
    {
      cle: "marque",
      titre: TITRES.marque,
      groupes: [
        {
          options: presentes("marque")
            .map((id) => ({ id, label: NOMS_MARQUES.get(id) ?? `#${id}` }))
            .sort((a, b) => a.label.localeCompare(b.label, "fr")),
        },
      ],
    },
    { cle: "dispo", titre: TITRES.dispo, groupes: [{ options: DISPO }] },
  ];
  const total = donnees?.total ?? 0;
  // Prix et disponibilité n'ont pas de compte par valeur dans l'API : le tiroir ne les grise pas
  const comptesTiroir = {
    ...comptes,
    prix: Object.fromEntries(PRIX.map((p) => [p.id, total])),
    dispo: { "1": total },
  };

  const reste = total - articles.length;
  const categoriesPuces = CATEGORIES.filter(
    (c) => c !== "lifestyle" && c !== "autre" && (comptes.categorie?.[c] ?? 0) > 0,
  )
    .sort((x, y) => (comptes.categorie?.[y] ?? 0) - (comptes.categorie?.[x] ?? 0))
    .slice(0, NB_PUCES)
    .sort((x, y) => CATEGORIES.indexOf(x) - CATEGORIES.indexOf(y));
  const categorieSeule =
    selection.categorie.length === 1 ? selection.categorie[0] : null;

  return (
    <>
      <Nav
        onChercher={() => {
          defilerVers(rechercheRef.current, -window.innerHeight / 3);
          rechercheRef.current
            ?.querySelector("input")
            ?.focus({ preventScroll: true });
        }}
      />
      <main
        className="overflow-x-clip"
        // Déposer une image sur la page lance aussi la recherche par photo
        onDragOver={(e) => {
          if ([...e.dataTransfer.types].includes("Files")) e.preventDefault();
        }}
        onDrop={(e) => {
          const image = e.dataTransfer.files?.[0];
          if (image?.type.startsWith("image/")) {
            e.preventDefault();
            void choisirPhoto(image);
          }
        }}
      >
        <EnTetePage
          pastille={
            donnees?.releveLe
              ? `Relevé le ${dateLongue(donnees.releveLe)}`
              : "Relevé chaque nuit"
          }
          titre={
            donnees
              ? `${nombre(total)} pièce${total > 1 ? "s" : ""}`
              : "Catalogue"
          }
          texte="Les pièces des marques de l'archive au même endroit. Les prix sont relevés chaque nuit sur leurs sites, et chaque pièce renvoie à sa page d'origine."
        >
          {/* Recherche · filtres · tri */}
          <div className="mt-8 flex flex-col gap-4 md:mt-[60px] lg:flex-row lg:items-center lg:justify-between">
            <div
              ref={rechercheRef}
              className="w-full lg:max-w-[720px] lg:flex-1"
            >
              <Recherche
                valeur={saisie}
                onChange={setSaisie}
                onSubmit={() => {
                  majParam("q", saisie.trim() || null);
                  rechercheRef.current?.querySelector("input")?.blur();
                  defilerVers(resultatsRef.current, -110);
                }}
                aide="Chercher une pièce : cardigan, chore jacket, loafers…"
              />
            </div>
            <div className="flex items-center justify-between gap-6 lg:justify-end lg:gap-[59px]">
              <div className="flex items-center gap-2 md:gap-3">
              {RECHERCHE_PHOTO_ACTIVE && (<>
              <button
                type="button"
                onClick={() => champPhotoRef.current?.click()}
                onPointerEnter={prechargerVisuel}
                onFocus={prechargerVisuel}
                aria-busy={etatPhoto === "analyse"}
                className={cn(
                  "inline-flex min-h-[54px] shrink-0 cursor-pointer items-center gap-2.5 rounded-pill py-[11px] pr-[18px] pl-4 transition-colors duration-240 ease-rw md:min-h-[62px]",
                  photo
                    ? "bg-encre text-papier"
                    : "verre-pill text-encre hover:bg-blanc",
                )}
              >
                <Icone nom="photo" taille={20} />
                <span className="t-cote-m">
                  {etatPhoto === "analyse" ? "Analyse…" : "Photo"}
                </span>
              </button>
              <input
                ref={champPhotoRef}
                type="file"
                accept="image/*"
                className="hidden"
                aria-label="Chercher avec une photo"
                onChange={(e) => {
                  void choisirPhoto(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
              </>)}
              <button
                type="button"
                onClick={() => setFiltresOuverts(true)}
                aria-haspopup="dialog"
                className={cn(
                  "inline-flex min-h-[54px] shrink-0 cursor-pointer items-center gap-2.5 rounded-pill py-[11px] pr-[18px] pl-4 transition-colors duration-240 ease-rw md:min-h-[62px]",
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
              </div>
              <button
                type="button"
                onClick={() => {
                  const i = TRIS.findIndex((t) => t.id === tri);
                  const suivant = TRIS[(i + 1) % TRIS.length].id;
                  majParam("tri", suivant === "pertinence" ? null : suivant);
                }}
                className="t-cote-m -my-3.5 min-w-0 cursor-pointer py-3.5 text-right transition-colors duration-240 ease-rw hover:text-signal sm:whitespace-nowrap"
              >
                Trier : {TRIS.find((t) => t.id === tri)?.label}
              </button>
            </div>
          </div>

          {/* Catégories : puces à choix unique (le tiroir permet d'en combiner plusieurs) */}
          <ul className="mt-6 flex flex-wrap gap-2 pt-1 pb-4 md:mt-9 md:gap-3">
            <li className="shrink-0">
              <Filtre
                label="Toutes"
                couleur="var(--color-signal)"
                ton="blanc"
                actif={selection.categorie.length === 0}
                onClick={() => majParam("categorie", null)}
              />
            </li>
            {categoriesPuces.map((c) => (
              <li key={c} className="shrink-0">
                <Filtre
                  label={libelleCategorie(c)}
                  compte={comptes.categorie?.[c]}
                  couleur="var(--color-graphite)"
                  ton="blanc"
                  actif={categorieSeule === c}
                  onClick={() =>
                    majParam("categorie", categorieSeule === c ? null : c)
                  }
                />
              </li>
            ))}
          </ul>

          {/* Couleur et genre en accès direct (maquette « Filtres avancés » 1237:1060) */}
          <div className="flex flex-wrap items-center gap-2.5 pb-4">
            <div className="flex flex-wrap items-center gap-2 rounded-[16px] border border-encre/10 bg-blanc px-4 py-2.5">
              <span className="font-mono text-[11px] font-medium tracking-[0.06em] text-graphite uppercase">
                Couleur
              </span>
              {COULEURS.map((c) => {
                const actif = selection.couleur.includes(c.id);
                const n = comptes.couleur?.[c.id] ?? 0;
                return (
                  <button
                    key={c.id}
                    type="button"
                    aria-pressed={actif}
                    disabled={!actif && donnees !== null && n === 0}
                    onClick={() => basculer("couleur", c.id)}
                    title={`${c.label}${donnees ? ` · ${n}` : ""}`}
                    aria-label={c.label}
                    className={cn(
                      "size-[26px] cursor-pointer rounded-full border border-encre/15 transition-[box-shadow,opacity] duration-240 ease-rw disabled:cursor-not-allowed disabled:opacity-25",
                      actif
                        ? "shadow-[0_0_0_2px_var(--color-blanc),0_0_0_3.5px_var(--color-encre)]"
                        : "hover:shadow-[0_0_0_2px_var(--color-blanc),0_0_0_3.5px_rgb(14_14_14/0.25)]",
                    )}
                    style={{ background: c.teinte }}
                  />
                );
              })}
            </div>
            <div
              role="group"
              aria-label="Genre"
              className="flex gap-1 rounded-[16px] border border-encre/10 bg-blanc p-1"
            >
              {GENRES.slice(0, 2).map((g) => {
                const actif =
                  selection.genre.length === 1 && selection.genre[0] === g.id;
                return (
                  <button
                    key={g.id}
                    type="button"
                    aria-pressed={actif}
                    onClick={() => majParam("genre", actif ? null : g.id)}
                    className={cn(
                      "t-cote-s min-h-10 cursor-pointer rounded-[12px] px-4 transition-colors duration-240 ease-rw",
                      actif
                        ? "bg-encre text-papier"
                        : "text-encre hover:bg-papier",
                    )}
                  >
                    {g.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Filtres actifs : pastilles retirables */}
          {nbFiltres > 0 && (
            <div className="flex flex-wrap items-center gap-2 pb-2">
              <span className="t-cote-s mr-1 text-graphite">
                {nombre(total)} résultat{total > 1 ? "s" : ""}
              </span>
              {CLES.flatMap((k) =>
                selection[k].map((v) => (
                  <button
                    key={`${k}-${v}`}
                    type="button"
                    onClick={() => basculer(k, v)}
                    aria-label={`Retirer le filtre ${libelle(k, v)}`}
                    className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-pill border border-encre bg-encre py-1.5 pr-2.5 pl-3.5 text-papier transition-colors duration-240 ease-rw hover:bg-carbone"
                  >
                    <span className="t-cote-s">{libelle(k, v)}</span>
                    <Icone nom="fermer" taille={14} />
                  </button>
                )),
              )}
              <button
                type="button"
                onClick={effacer}
                className="t-cote-s ml-1 cursor-pointer py-2 underline underline-offset-4 transition-colors duration-240 ease-rw hover:text-signal"
              >
                Tout effacer
              </button>
            </div>
          )}
        </EnTetePage>

        <TiroirFiltres
          ouvert={filtresOuverts}
          onFermer={() => setFiltresOuverts(false)}
          sections={sections}
          selection={selection}
          comptes={comptesTiroir}
          voir={
            total === 0
              ? "Aucune pièce"
              : `Voir ${nombre(total)} pièce${total > 1 ? "s" : ""}`
          }
          onBasculer={(k, v) => basculer(k as Cle, v)}
          onEffacer={effacer}
        />

        {/* ── Résultats ── */}
        <section
          ref={resultatsRef}
          id="resultats"
          aria-busy={chargement}
          className="pt-6 md:pt-10"
        >
          <Conteneur>
            {(photo || etatPhoto !== "repos") && (
              <div className="mb-6 flex flex-wrap items-center gap-4 rounded-[22px] bg-blanc p-3 pr-5 shadow-repos md:mb-8">
                {photo && (
                  <img
                    src={photo.apercu}
                    alt="Ta photo"
                    className="size-16 rounded-[14px] object-cover"
                  />
                )}
                <div className="min-w-0 flex-1" role="status">
                  <p className="t-cote-m">
                    {etatPhoto === "analyse"
                      ? "Analyse de la photo…"
                      : etatPhoto === "erreur"
                        ? "La photo n'a pas pu être analysée"
                        : "Pièces proches de ta photo"}
                  </p>
                  <p className="mt-1 text-[13px] leading-[1.4] text-graphite">
                    {etatPhoto === "analyse"
                      ? "Sur ton appareil : la photo n'est envoyée nulle part. Le premier essai charge le modèle, quelques secondes."
                      : etatPhoto === "erreur"
                        ? "Essaie une autre image (JPEG, PNG ou WebP), ou réessaie dans un instant."
                        : `${visuel ? visuel.articles.length : "…"} pièces, de la plus proche à la moins proche. Les filtres s'appliquent aussi ; la photo n'a pas quitté ton appareil.`}
                  </p>
                </div>
                {(photo || etatPhoto === "erreur") && (
                  <button
                    type="button"
                    onClick={retirerPhoto}
                    className="t-cote-s inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-pill border border-encre px-3.5 transition-colors duration-240 ease-rw hover:bg-encre hover:text-papier"
                  >
                    Retirer la photo
                    <Icone nom="fermer" taille={14} />
                  </button>
                )}
              </div>
            )}
            {photo ? (
              visuel && visuel.articles.length === 0 ? (
                <p className="t-serif-m py-16">
                  Aucune pièce proche avec ces filtres.
                </p>
              ) : (
                <ul className="grid grid-cols-2 gap-x-3 gap-y-4 transition-opacity duration-240 sm:grid-cols-3 md:gap-x-5 md:gap-y-7 xl:grid-cols-4">
                  {!visuel
                    ? Array.from({ length: 8 }, (_, i) => (
                        <li
                          key={i}
                          className="aspect-[3/4.6] animate-pulse rounded-[22px] bg-blanc/70"
                        />
                      ))
                    : visuel.articles.map((a) => (
                        <li key={a.id}>
                          <CarteArticle article={a} onOuvrir={ouvrir} />
                        </li>
                      ))}
                </ul>
              )
            ) : erreur && articles.length === 0 ? (
              <div className="flex flex-col items-start gap-6 py-16 md:py-24">
                <p className="t-serif-m md:t-serif-l">
                  Le catalogue est momentanément indisponible.
                </p>
                <Bouton type="contour" onClick={() => setEssai((n) => n + 1)}>
                  Réessayer
                </Bouton>
              </div>
            ) : !chargement && total === 0 ? (
              <div className="flex flex-col items-start gap-6 py-16 md:py-24">
                <p className="t-serif-m md:t-serif-l">
                  Aucune pièce{q && ` pour « ${q} »`} avec ces filtres.
                </p>
                <p className="max-w-[560px] text-graphite">
                  Les marques écrivent souvent en anglais : essaie « turtleneck
                  » plutôt que « col roulé ».
                </p>
                <Bouton
                  type="verre"
                  onClick={() => {
                    setSaisie("");
                    setParams({}, { replace: true });
                  }}
                >
                  Tout réafficher
                </Bouton>
              </div>
            ) : (
              <ul
                className={cn(
                  "grid grid-cols-2 gap-x-3 gap-y-4 transition-opacity duration-240 sm:grid-cols-3 md:gap-x-5 md:gap-y-7 xl:grid-cols-4",
                  chargement && page === 1 && "opacity-60",
                )}
              >
                {articles.length === 0
                  ? Array.from({ length: 8 }, (_, i) => (
                      <li
                        key={i}
                        className="aspect-[3/4.6] animate-pulse rounded-[22px] bg-blanc/70"
                      />
                    ))
                  : articles.map((a) => (
                      <li key={a.id}>
                        <CarteArticle article={a} onOuvrir={ouvrir} />
                      </li>
                    ))}
              </ul>
            )}

            {!photo && articles.length > 0 && (
              <div className="mt-16 flex flex-col items-center gap-[27px] md:mt-[100px]">
                {reste > 0 && (
                  <Bouton
                    type="encre"
                    onClick={() => !chargement && setPage((p) => p + 1)}
                  >
                    {chargement && page > 1
                      ? "Chargement…"
                      : `Charger ${Math.min(reste, 24)} pièces de plus`}
                  </Bouton>
                )}
                <p className="t-cote-m text-graphite" role="status">
                  {nombre(articles.length)} /{" "}
                  {nombre(total)}
                </p>
                <p className="max-w-[560px] text-center text-[13px] leading-[1.45] text-graphite">
                  Prix relevés sur les sites officiels des marques, sans
                  affiliation : rework° ne vend rien. Certaines marques bloquent
                  la lecture automatique de leur catalogue ; elles
                  n'apparaissent pas ici.
                </p>
              </div>
            )}
          </Conteneur>
        </section>

        <div className="h-10" />
      </main>
      <FicheArticle id={article} onFermer={() => ouvrir(null)} />
      <Footer />
    </>
  );
}

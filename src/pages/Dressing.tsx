// Dressing : des tenues repérées sur Pinterest et Cosmos, recomposées avec les marques de l'archive, un budget au choix par pièce.
// /dressing (tenues + sélection de la semaine), /dressing/:slug (fiche tenue, ?b=1-2-2-3), /dressing/selections (archive).
import { useEffect, useMemo, type CSSProperties } from "react";
import { Navigate, useParams, useSearchParams } from "react-router";
import { Apparition } from "../components/Apparition";
import { CartePiece } from "../components/Dressing/CartePiece";
import { EnTetePage } from "../components/EnTetePage";
import { FicheDossier } from "../components/Fiche";
import { Footer } from "../components/Footer";
import { Conteneur } from "../components/Grille";
import { Nav } from "../components/Nav";
import { Orbe } from "../components/Rew/CarteRew";
import { DOMAINES } from "../data/brands";
import {
  NIVEAUX_BUDGET,
  SIGNES,
  STYLES,
  TENUES_PUBLIEES,
  TENUE_PAR_SLUG,
  choixDepuisUrl,
  choixVersUrl,
  formatPrix,
  fourchette,
  lienTenue,
  niveauProche,
  niveauxDispo,
  produitDispo,
  tenuesProches,
  totalChoix,
  type Choix,
  type NiveauBudget,
  type Tenue,
} from "../data/dressing";
import {
  estSemaineCourante,
  selectionCourante,
  selectionsPubliees,
  type Selection,
} from "../data/selections";
import { cn } from "../lib/cn";
import { LIENS } from "../lib/liens";
import { metaDressing, metaSelections, metaTenue } from "../lib/meta";
import { rew } from "../lib/rew/client";
import { useMeta } from "../lib/useMeta";

const PHRASE =
  "Des tenues repérées sur Pinterest et Cosmos, recomposées avec les marques de l'archive. Choisis ton budget pièce par pièce.";
const GENRES = [
  { id: "", label: "Tous" },
  { id: "homme", label: "Homme" },
  { id: "femme", label: "Femme" },
] as const;

const fourchetteTexte = (t: Tenue) => {
  const f = fourchette(t);
  return f.min === f.max
    ? formatPrix(f.min)
    : `de ${formatPrix(f.min)} à ${formatPrix(f.max)}`;
};
const saisonGenre = (t: Tenue) =>
  [t.genre === "homme" ? "Homme" : "Femme", t.saison]
    .filter(Boolean)
    .join(" · ");

function Chip({
  actif,
  onClick,
  children,
}: {
  actif: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={actif}
      className={cn(
        "t-cote-s min-h-11 cursor-pointer rounded-pill border px-4 transition-colors duration-240 ease-rw",
        actif
          ? "border-encre bg-encre text-papier"
          : "border-encre/15 bg-blanc/60 text-encre hover:border-encre/40",
      )}
    >
      {children}
    </button>
  );
}

/** Carte de tenue : la fiche à onglet du site, image de la tenue en couverture */
function CarteTenue({ t }: { t: Tenue }) {
  return (
    <FicheDossier
      onglet={t.id}
      domaine={DOMAINES.mode}
      meta={saisonGenre(t)}
      titre={t.style}
      description={`${t.phrase} ${fourchetteTexte(t)}.`}
      image={t.image}
      initiale={t.style[0]}
      pastille={t.credit}
      href={lienTenue(t.slug)}
      className="max-w-none"
    />
  );
}

// ── Sélection de la semaine ──

export function SelectionSemaine({
  selection,
  titreNiveau = "h2",
}: {
  selection: Selection;
  titreNiveau?: "h2" | "h3";
}) {
  const Titre = titreNiveau;
  return (
    <section aria-label={`Les sélections de la semaine ${selection.numero}`}>
      <p className="t-cote-s md:t-cote-m text-signal">
        {estSemaineCourante(selection)
          ? `/ Les sélections de la semaine — semaine ${selection.numero}`
          : `/ Sélection de la semaine ${selection.numero} (${selection.annee})`}
      </p>
      <Titre className="mt-2 font-display text-[clamp(30px,4vw,52px)] leading-[0.95] font-semibold tracking-[-0.03em]">
        {selection.theme}
      </Titre>
      <p className="mt-2 max-w-[640px] font-serif text-[clamp(20px,2.2vw,28px)] leading-[1.15] italic">
        {selection.phrase}
      </p>
      <div className="-mx-[var(--marge)] mt-6 flex snap-x snap-mandatory gap-3 overflow-x-auto px-[var(--marge)] pb-3 md:mx-0 md:grid md:grid-cols-4 md:gap-4 md:overflow-visible md:px-0 xl:grid-cols-4">
        {selection.produits.map((p) => (
          <CartePiece
            key={p.id}
            produit={p}
            compacte
            libelleBouton="Voir ↗"
            className="w-[68vw] max-w-[280px] shrink-0 snap-start md:w-auto md:max-w-none"
          />
        ))}
      </div>
    </section>
  );
}

// ── /dressing ──

export default function Dressing() {
  useMeta(metaDressing());
  const [params, setParams] = useSearchParams();
  const genre = params.get("genre") ?? "";
  const style = params.get("style") ?? "";
  const selection = selectionCourante();
  const tenues = TENUES_PUBLIEES.filter(
    (t) => (!genre || t.genre === genre) && (!style || t.style === style),
  );
  const filtrer = (cle: string, v: string) => {
    const p = new URLSearchParams(params);
    if (v) p.set(cle, v);
    else p.delete(cle);
    setParams(p, { replace: true, preventScrollReset: true });
  };

  return (
    <>
      <Nav />
      <main className="overflow-x-clip">
        <EnTetePage titre="Dressing" texte={PHRASE}>
          <div
            className="mt-7 flex flex-wrap gap-2 md:mt-9"
            role="group"
            aria-label="Filtrer les tenues"
          >
            {GENRES.map((g) => (
              <Chip
                key={g.id}
                actif={genre === g.id}
                onClick={() => filtrer("genre", g.id)}
              >
                {g.label}
              </Chip>
            ))}
            <span aria-hidden className="mx-1 w-px self-stretch bg-encre/15" />
            {STYLES.map((s) => (
              <Chip
                key={s}
                actif={style === s}
                onClick={() => filtrer("style", style === s ? "" : s)}
              >
                {s}
              </Chip>
            ))}
          </div>
        </EnTetePage>

        {selection && (
          <Conteneur className="pt-14 md:pt-20">
            <Apparition>
              <SelectionSemaine selection={selection} />
              <a
                href={LIENS.selections}
                className="t-cote-s mt-4 inline-flex min-h-11 items-center text-graphite underline underline-offset-4 transition-colors hover:text-signal"
              >
                Sélections précédentes →
              </a>
            </Apparition>
          </Conteneur>
        )}

        <Conteneur className="pt-16 pb-24 md:pt-24 md:pb-32">
          <p className="t-cote-s md:t-cote-m text-signal">
            / Les tenues — {tenues.length}
          </p>
          {tenues.length ? (
            <div className="mt-6 grid gap-x-5 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
              {tenues.map((t) => (
                <CarteTenue key={t.slug} t={t} />
              ))}
            </div>
          ) : (
            <p className="mt-6 text-graphite">
              Aucune tenue pour ce filtre pour l'instant.
            </p>
          )}
        </Conteneur>
      </main>
      <Footer />
    </>
  );
}

// ── /dressing/:slug ──

/** Sélecteur de budget d'une pièce : niveau vide = pointillés « — », inactif, infobulle (maquette 13.4) */
function SelecteurNiveau({
  piece,
  choix,
  onChoix,
  nom,
}: {
  piece: Tenue["pieces"][number];
  choix: NiveauBudget | null;
  onChoix: (n: NiveauBudget) => void;
  nom: string;
}) {
  const dispo = niveauxDispo(piece);
  return (
    <div role="radiogroup" aria-label={`Budget pour : ${nom}`} className="inline-flex gap-1.5 rounded-pill bg-papier p-[5px]">
      {NIVEAUX_BUDGET.map((n) => {
        const ok = dispo.includes(n);
        if (!ok)
          return (
            <span key={n} className="group/vide relative">
              <button
                type="button"
                role="radio"
                aria-checked={false}
                aria-disabled="true"
                aria-label={`${SIGNES[n]} — pas encore de pièce à ce prix`}
                className="min-h-11 min-w-12 cursor-not-allowed rounded-pill border border-dashed border-brume px-4 font-mono text-[14px] font-medium text-graphite/70"
              >
                —
              </button>
              <span
                role="tooltip"
                className="pointer-events-none absolute top-full right-0 z-30 mt-2 hidden rounded-[10px] bg-encre px-3.5 py-2 text-[13px] whitespace-nowrap text-blanc group-hover/vide:block group-focus-within/vide:block"
              >
                Pas encore de pièce à ce prix
              </span>
            </span>
          );
        return (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={choix === n}
            onClick={() => onChoix(n)}
            className={cn(
              "min-h-11 min-w-12 cursor-pointer rounded-pill px-4 font-mono text-[14px] font-medium transition-colors duration-200 ease-rw",
              choix === n ? "bg-encre text-blanc" : "text-encre hover:bg-encre/8",
            )}
          >
            {SIGNES[n]}
          </button>
        );
      })}
    </div>
  );
}

/** « Tout passer en » : le niveau commun à toutes les pièces choisies, s'il y en a un */
const niveauCommun = (c: Choix) => (c.length && c.every((n) => n && n === c[0]) ? c[0] : null);

export function TenuePage() {
  const { slug = "" } = useParams();
  const t = TENUE_PAR_SLUG.get(slug);
  const [params, setParams] = useSearchParams();
  useMeta(t ? metaTenue(t) : null);
  const choix: Choix = useMemo(
    () => (t ? choixDepuisUrl(t, params.get("b")) : []),
    [t, params],
  );
  // Mobile : le bouton REW flottant est intégré à la barre de budget fixe (il ne recouvre plus rien)
  useEffect(() => {
    document.documentElement.dataset.rewIntegre = "";
    return () => {
      delete document.documentElement.dataset.rewIntegre;
    };
  }, []);
  if (!t || !TENUES_PUBLIEES.includes(t))
    return <Navigate to={LIENS.dressing} replace />;

  const changer = (c: Choix) => {
    const p = new URLSearchParams(params);
    p.set("b", choixVersUrl(c));
    setParams(p, { replace: true, preventScrollReset: true });
  };
  const tout = (n: NiveauBudget) =>
    changer(t.pieces.map((p) => niveauProche(p, n)));
  const total = totalChoix(t, choix);
  const f = fourchette(t);
  const commun = niveauCommun(choix);
  const proches = tenuesProches(t);
  const variante = () =>
    // La demande part tout de suite (avant : champ pré-rempli terminé par « Budget : », rien ne se passait)
    rew.ouvrir({
      texte: `Propose-moi une variante de la tenue « ${t.style} » du Dressing (${t.id}, ${t.genre === "homme" ? "pour homme" : "pour femme"}) : ${t.pieces.map((p) => p.description.toLowerCase()).join(", ")}. Garde le même esprit avec d'autres marques de l'archive${total ? `, pour un budget d'environ ${Math.round(total)} € au total` : ""}.`,
      envoyer: true,
    });

  return (
    <>
      <Nav />
      <main className="overflow-x-clip pb-24 md:pb-0">
        <Conteneur className="pt-[84px] md:pt-[128px]">
          <a
            href={LIENS.dressing}
            className="inline-flex min-h-11 items-center font-mono text-[12px] tracking-[0.06em] text-encre transition-colors hover:text-signal md:text-[13px]"
          >
            ← Dressing
          </a>
          <div className="mt-2 grid gap-8 md:mt-3 md:grid-cols-[minmax(0,560fr)_minmax(0,660fr)] md:gap-[60px]">
            {/* Image de la tenue, sticky sur desktop */}
            <figure className="md:sticky md:top-24 md:self-start">
              <div className="relative overflow-hidden rounded-[24px] bg-brume md:rounded-[28px]">
                {t.image ? (
                  <img
                    src={t.image}
                    alt={`Tenue ${t.style} : ${t.pieces.map((p) => p.description.toLowerCase()).join(", ")}`}
                    className="block aspect-[358/440] w-full object-cover md:aspect-[560/760] md:max-h-[78vh]"
                  />
                ) : (
                  <div className="grid aspect-[4/5] place-items-center text-graphite">Image à venir</div>
                )}
              </div>
              <figcaption className="t-cote-s mt-3 text-graphite">
                Image : {t.credit} —{" "}
                <a
                  href={t.imageSource}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline underline-offset-2 transition-colors hover:text-signal"
                >
                  voir l'original ↗
                </a>
              </figcaption>
            </figure>

            <div>
              <p className="font-mono text-[12px] font-medium tracking-[0.08em] text-signal-texte uppercase md:text-[13px]">
                R° {t.id} · {saisonGenre(t)}
              </p>
              <h1 className="mt-1 font-display text-[48px] leading-none font-extrabold tracking-[-0.05em] md:text-[84px]">
                {t.style}
              </h1>
              <p className="mt-2 font-serif text-[24px] leading-[1.1] italic md:text-[34px]">{t.phrase}</p>

              {/* Barre de budget en verre, sticky (desktop) */}
              <div className="verre sticky top-24 z-20 mt-7 hidden items-center justify-between gap-4 rounded-[28px] !bg-blanc/75 py-5 pr-7 pl-6 md:flex">
                <div className="flex flex-col gap-2.5">
                  <p className="t-cote-s text-graphite">Tout passer en</p>
                  <div role="group" aria-label="Choisir le même budget pour toutes les pièces" className="inline-flex gap-1.5 rounded-pill bg-blanc p-[5px]">
                    {NIVEAUX_BUDGET.map((n) => (
                      <button
                        key={n}
                        type="button"
                        aria-pressed={commun === n}
                        onClick={() => tout(n)}
                        className={cn(
                          "min-h-11 cursor-pointer rounded-pill px-[26px] font-mono text-[16px] font-medium transition-colors duration-200 ease-rw",
                          commun === n ? "bg-encre text-blanc" : "text-encre hover:bg-encre/8",
                        )}
                      >
                        {SIGNES[n]}
                      </button>
                    ))}
                  </div>
                </div>
                <p className="flex flex-col items-end gap-1 text-right" aria-live="polite">
                  <span className="t-cote-s text-graphite">Total de la tenue</span>
                  <span className="font-display text-[52px] leading-none font-extrabold tracking-[-0.04em] tabular-nums">
                    {formatPrix(total)}
                  </span>
                  <span className="font-mono text-[12px] text-graphite">
                    {t.pieces.length} pièces · de {formatPrix(f.min)} à {formatPrix(f.max)}
                  </span>
                </p>
              </div>

              <ol className="mt-6 flex flex-col gap-2.5 md:mt-2.5">
                {t.pieces.map((p, i) => {
                  const n = choix[i];
                  const produit = n ? produitDispo(p.options[n]) : undefined;
                  return (
                    <li key={i} className="flex flex-col gap-3 rounded-[24px] bg-blanc p-4 md:gap-3.5 md:px-6 md:py-[22px]">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-mono text-[12px] font-medium tracking-[0.08em] text-signal-texte uppercase">
                            {String(i + 1).padStart(2, "0")} — {p.role}
                          </p>
                          <p className="sr-only">{p.description}</p>
                        </div>
                        <SelecteurNiveau
                          piece={p}
                          nom={p.role}
                          choix={n}
                          onChoix={(v) => changer(choix.map((c, j) => (j === i ? v : c)))}
                        />
                      </div>
                      {/* Règle de publication : chaque pièce d'une tenue publiée a au moins un niveau rempli */}
                      {produit && (
                        <div className="grid">
                          <CartePiece key={produit.id} produit={produit} variante="fiche" className="dressing-fondu [grid-area:1/1]" />
                        </div>
                      )}
                    </li>
                  );
                })}
              </ol>

              <div className="mt-6 flex flex-wrap gap-3 md:mt-4">
                <button
                  type="button"
                  onClick={variante}
                  className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-pill border-[1.2px] border-encre px-6 text-[15px] font-medium text-encre transition-colors duration-240 ease-rw hover:bg-encre hover:text-papier"
                >
                  Demander une variante à REW
                </button>
              </div>
            </div>
          </div>
        </Conteneur>

        {proches.length > 0 && (
          <Conteneur className="pt-20 pb-24 md:pt-28 md:pb-32">
            <p className="t-cote-s md:t-cote-m text-signal-texte">/ Tenues proches</p>
            <div className="mt-6 grid gap-x-5 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
              {proches.map((x) => (
                <CarteTenue key={x.slug} t={x} />
              ))}
            </div>
          </Conteneur>
        )}
      </main>

      {/* Barre de budget mobile, fixe en bas : total + « Tout en » + REW intégré (maquette 13.4 mobile) */}
      <div className="fixed inset-x-3 bottom-[max(12px,env(safe-area-inset-bottom))] z-40 flex h-16 items-center justify-between gap-2 rounded-pill bg-encre py-2.5 pr-2.5 pl-4 text-blanc shadow-levee md:hidden">
        <p className="flex min-w-0 flex-col leading-none" aria-live="polite">
          <span className="font-display text-[24px] font-extrabold tracking-[-0.03em] tabular-nums">{formatPrix(total)}</span>
          <span className="mt-1 font-mono text-[11px] text-blanc/70">{commun ? `Tout en ${SIGNES[commun]}` : "Budget mixte"}</span>
        </p>
        <div role="group" aria-label="Choisir le même budget pour toutes les pièces" className="flex gap-1 rounded-pill bg-blanc/12 p-1">
          {NIVEAUX_BUDGET.map((n) => (
            <button
              key={n}
              type="button"
              aria-pressed={commun === n}
              onClick={() => tout(n)}
              className={cn(
                "min-h-11 min-w-11 cursor-pointer rounded-pill px-3 font-mono text-[13px] font-medium transition-colors duration-200 ease-rw",
                commun === n ? "bg-blanc text-encre" : "text-blanc",
              )}
            >
              {SIGNES[n]}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => rew.ouvrir()}
          aria-label="Parler à REW, ton curateur culturel"
          className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full"
        >
          <Orbe taille={40} />
        </button>
      </div>
      <Footer />
    </>
  );
}

// ── /dressing/selections ──

export function SelectionsPage() {
  useMeta(metaSelections());
  const liste = selectionsPubliees();
  return (
    <>
      <Nav />
      <main className="overflow-x-clip">
        <EnTetePage
          titre="Les sélections"
          texte="Chaque semaine, six à huit pièces autour d'un thème de saison, de marques différentes et à tous les budgets."
        />
        <Conteneur className="flex flex-col gap-20 pt-14 pb-24 md:gap-28 md:pt-20 md:pb-32">
          {liste.map((s, i) => (
            <Apparition key={s.semaine}>
              <div style={{ "--i": i } as CSSProperties}>
                <SelectionSemaine selection={s} />
              </div>
            </Apparition>
          ))}
          <a
            href={LIENS.dressing}
            className="t-cote-s inline-flex min-h-11 items-center text-graphite underline underline-offset-4 hover:text-signal"
          >
            ← Retour au Dressing
          </a>
        </Conteneur>
      </main>
      <Footer />
    </>
  );
}

import { useEffect, useRef, useState } from "react";
import type { ArticleFiche } from "../../lib/catalogue/types";
import { COULEURS, EUROS, dateLongue } from "../../lib/catalogue/options";
import { cn } from "../../lib/cn";
import { lenis } from "../../lib/mouvement";
import { Bouton } from "../Bouton";
import { Icone } from "../Icone";

type FicheArticleProps = {
  /** Id de la pièce ouverte (?article= dans l'URL), null = fermée */
  id: string | null;
  onFermer: () => void;
};

const TEINTES = new Map(COULEURS.map((c) => [c.id, c.teinte]));

/**
 * Fiche d'une pièce, par-dessus le catalogue. Mise en page de la fiche tenue du Dressing (maquette 1235:902) :
 * grande image à gauche ; à droite la cote rouge, le nom, la carte de prix en verre, les tailles et les matières.
 * Le prix affiché est celui du dernier relevé : le bouton principal renvoie au site de la marque pour le prix actuel.
 * Aucune lecture du site de la marque n'a lieu à l'ouverture : tout vient de la base du catalogue.
 */
export function FicheArticle({ id, onFermer }: FicheArticleProps) {
  const [fiche, setFiche] = useState<ArticleFiche | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [image, setImage] = useState(0);
  const panneauRef = useRef<HTMLDivElement>(null);
  const ouvert = id !== null;

  useEffect(() => {
    if (!id) return;
    const ctrl = new AbortController();
    setFiche(null);
    setErreur(null);
    setImage(0);
    fetch(`/api/articles/${encodeURIComponent(id)}`, { signal: ctrl.signal })
      .then((r) =>
        r.ok
          ? (r.json() as Promise<ArticleFiche>)
          : Promise.reject(r.status === 404 ? "introuvable" : "erreur"),
      )
      .then(setFiche)
      .catch((e) => {
        if (e?.name !== "AbortError") setErreur(String(e));
      });
    return () => ctrl.abort();
  }, [id]);

  useEffect(() => {
    if (!ouvert) return;
    document.documentElement.style.overflow = "hidden";
    lenis.arreter();
    const surTouche = (e: KeyboardEvent) => e.key === "Escape" && onFermer();
    window.addEventListener("keydown", surTouche);
    panneauRef.current?.focus();
    return () => {
      document.documentElement.style.overflow = "";
      lenis.reprendre();
      window.removeEventListener("keydown", surTouche);
    };
  }, [ouvert]);

  const f = fiche;
  const images = f?.images.length ? f.images : f?.image ? [f.image] : [];
  const prixOrigine =
    f && f.prix != null && f.devise && f.devise !== "EUR"
      ? new Intl.NumberFormat("fr-FR", {
          style: "currency",
          currency: f.devise,
        }).format(f.prix)
      : null;

  return (
    <div
      aria-hidden={!ouvert}
      className={cn(
        "fixed inset-0 z-[60] transition-[visibility] duration-300",
        ouvert ? "visible" : "invisible",
      )}
    >
      <button
        type="button"
        tabIndex={-1}
        aria-label="Fermer la fiche"
        onClick={onFermer}
        className={cn(
          "absolute inset-0 cursor-default bg-encre/30 transition-opacity duration-300 ease-rw",
          ouvert ? "opacity-100" : "opacity-0",
        )}
      />

      <div
        ref={panneauRef}
        role="dialog"
        aria-modal="true"
        aria-label={f ? `${f.marque} — ${f.nom}` : "Fiche de la pièce"}
        tabIndex={-1}
        data-lenis-prevent
        className={cn(
          "absolute inset-y-0 right-0 w-full overflow-y-auto overscroll-contain bg-papier shadow-levee outline-none transition-transform duration-400 ease-rw lg:w-[min(1120px,92vw)] lg:rounded-l-dossier",
          ouvert ? "translate-x-0" : "translate-x-full",
        )}
      >
        <div className="sticky top-0 z-10 flex justify-end p-3 md:p-5">
          <button
            type="button"
            onClick={onFermer}
            aria-label="Fermer"
            className="verre-pill grid size-11 cursor-pointer place-items-center rounded-pill text-encre transition-colors duration-240 ease-rw hover:bg-blanc"
          >
            <Icone nom="fermer" taille={20} />
          </button>
        </div>

        {erreur ? (
          <div className="flex flex-col items-start gap-6 px-6 pb-16 md:px-12">
            <p className="t-serif-m">
              {erreur === "introuvable"
                ? "Cette pièce n'est plus dans le catalogue."
                : "La fiche n'a pas pu être chargée. Réessaie dans un instant."}
            </p>
            <Bouton type="contour" onClick={onFermer}>
              Retour au catalogue
            </Bouton>
          </div>
        ) : !f ? (
          <div className="grid gap-8 px-6 pb-16 md:px-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
            <div className="aspect-[4/5] animate-pulse rounded-[28px] bg-blanc" />
            <div className="flex flex-col gap-4">
              <div className="h-4 w-40 animate-pulse rounded-pill bg-blanc" />
              <div className="h-12 w-3/4 animate-pulse rounded-pill bg-blanc" />
              <div className="mt-4 h-36 animate-pulse rounded-[28px] bg-blanc" />
            </div>
          </div>
        ) : (
          <div className="grid gap-8 px-4 pb-16 md:px-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-14">
            {/* Images */}
            <div className="lg:sticky lg:top-6 lg:self-start">
              <div className="relative aspect-[4/5] overflow-hidden rounded-[28px] bg-blanc">
                {images[image] && (
                  <img
                    src={images[image]}
                    alt={f.nom}
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 size-full object-cover"
                  />
                )}
              </div>
              {images.length > 1 && (
                <ul className="mt-3 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
                  {images.map((src, i) => (
                    <li key={src} className="shrink-0">
                      <button
                        type="button"
                        onClick={() => setImage(i)}
                        aria-label={`Image ${i + 1}`}
                        aria-pressed={i === image}
                        className={cn(
                          "block h-[84px] w-[68px] cursor-pointer overflow-hidden rounded-[12px] border-[1.5px] bg-blanc transition-colors duration-240 ease-rw",
                          i === image
                            ? "border-encre"
                            : "border-transparent hover:border-encre/30",
                        )}
                      >
                        <img
                          src={src}
                          alt=""
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="size-full object-cover"
                        />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-3 font-mono text-[11px] tracking-[0.08em] text-graphite uppercase">
                Images : {f.marque} —{" "}
                <a
                  href={f.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline underline-offset-2 transition-colors hover:text-signal"
                >
                  voir l'original ↗
                </a>
              </p>
            </div>

            {/* Informations */}
            <div className="flex flex-col">
              <p className="font-mono text-[12px] font-medium tracking-[0.08em] text-signal-texte uppercase md:text-[13px]">
                {[f.marque, f.categorie, f.genre].filter(Boolean).join(" · ")}
              </p>
              <h2
                className="mt-3 font-display text-[clamp(28px,3.4vw,46px)] leading-[1] font-extrabold tracking-[-0.035em] [overflow-wrap:anywhere] [font-variation-settings:'opsz'_96]"
                translate="no"
              >
                {f.nom}
              </h2>

              {/* Prix relevé (verre) */}
              <div className="verre mt-7 flex flex-col items-start gap-5 rounded-[28px] p-5 shadow-repos md:p-6">
                <div>
                  <p className="font-mono text-[11px] font-medium tracking-[0.08em] text-graphite uppercase">
                    Prix relevé le {dateLongue(f.releveLe)}
                  </p>
                  <p className="mt-1 font-display text-[44px] leading-none font-extrabold tracking-[-0.04em] tabular-nums md:text-[52px]">
                    {f.prixEUR != null ? EUROS.format(f.prixEUR) : "—"}
                  </p>
                  <p className="mt-2 font-mono text-[12px] text-graphite">
                    {prixOrigine
                      ? `${prixOrigine} sur le site, converti au taux BCE du jour`
                      : "Prix du site de la marque"}
                    {f.retire
                      ? " · plus en ligne"
                      : !f.dispo
                        ? " · épuisé au dernier relevé"
                        : ""}
                  </p>
                </div>
                <Bouton type="encre" href={f.url} externe className="shrink-0">
                  Voir le prix actuel chez la marque
                </Bouton>
              </div>
              <p className="mt-3 text-[13px] leading-[1.45] text-graphite">
                Le prix a pu changer depuis le relevé. rework° ne vend rien et
                ne touche aucune commission : le lien mène directement à la page
                de la pièce chez {f.marque}.
              </p>

              {/* Tailles */}
              {f.tailles.length > 0 && (
                <section className="mt-9">
                  <h3 className="t-cote-m mb-3">Tailles au dernier relevé</h3>
                  <ul className="flex flex-wrap gap-2">
                    {f.tailles.map((t) => (
                      <li
                        key={t.label}
                        className={cn(
                          "t-cote-s inline-flex min-h-10 items-center rounded-pill border px-3.5",
                          t.dispo
                            ? "border-encre/15 bg-blanc text-encre"
                            : "border-dashed border-encre/15 text-graphite line-through",
                        )}
                        title={t.dispo ? "Disponible" : "Épuisée"}
                      >
                        {t.label}
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {/* Couleur et matières */}
              {(f.couleursDetail.length > 0 || f.matieres.length > 0) && (
                <dl className="mt-9 grid gap-6 sm:grid-cols-2">
                  {f.couleursDetail.length > 0 && (
                    <div>
                      <dt className="t-cote-m mb-3">Couleur</dt>
                      <dd className="flex flex-wrap gap-2">
                        {f.couleursDetail.map((c, i) => (
                          <span
                            key={`${c.nom}-${i}`}
                            className="t-cote-s inline-flex min-h-10 items-center gap-2 rounded-pill bg-blanc px-3.5"
                          >
                            {c.famille && (
                              <span
                                aria-hidden
                                className="size-3.5 rounded-full border border-encre/15"
                                style={{ background: TEINTES.get(c.famille) }}
                              />
                            )}
                            {c.nom ?? c.famille}
                          </span>
                        ))}
                      </dd>
                    </div>
                  )}
                  {f.matieres.length > 0 && (
                    <div>
                      <dt className="t-cote-m mb-3">Matières</dt>
                      <dd className="flex flex-wrap gap-2">
                        {f.matieres.map((m) => (
                          <span
                            key={m}
                            className="t-cote-s inline-flex min-h-10 items-center rounded-pill bg-blanc px-3.5"
                          >
                            {m}
                          </span>
                        ))}
                      </dd>
                    </div>
                  )}
                </dl>
              )}

              {f.description && (
                <section className="mt-9">
                  <h3 className="t-cote-m mb-3">Description de la marque</h3>
                  <p className="line-clamp-[8] text-[15px] leading-[1.55] whitespace-pre-line text-encre/85">
                    {f.description}
                  </p>
                </section>
              )}

              <div className="mt-10 flex flex-wrap gap-3">
                <Bouton type="contour" href={f.ficheMarque}>
                  {`${f.marque} sur rework°`}
                </Bouton>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

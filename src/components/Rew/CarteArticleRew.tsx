import type { CSSProperties } from "react";
import {
  EUROS,
  dateCourte,
  libelleCategorie,
} from "../../lib/catalogue/options";
import { cn } from "../../lib/cn";
import type { ArticleRew } from "../../lib/rew/types";

/**
 * Pièce du catalogue proposée par REW (outil chercher_articles) : vignette, marque (→ fiche rework°), nom, prix relevé.
 * Le bouton ouvre la fiche de la pièce dans le catalogue rework° (qui renvoie à la marque pour le prix actuel) :
 * pas de lien d'achat direct. Toutes les données viennent de la base du catalogue, jamais du modèle.
 */
export function CarteArticleRew({
  article,
  className,
  style,
}: {
  article: ArticleRew;
  className?: string;
  style?: CSSProperties;
}) {
  const image = article.miniature ?? article.image;
  return (
    <article
      className={cn(
        "flex gap-4 rounded-[22px] border border-encre/8 bg-blanc p-3 pr-4 text-encre shadow-repos",
        className,
      )}
      style={style}
    >
      <a
        href={article.fiche}
        tabIndex={-1}
        aria-hidden
        className="relative block aspect-[4/5] w-[104px] shrink-0 overflow-hidden rounded-[14px] bg-papier md:w-[120px]"
      >
        {image && (
          <img
            src={image}
            alt=""
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            className="absolute inset-0 size-full object-contain"
          />
        )}
      </a>
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="t-cote-s text-graphite">
          <a
            href={article.ficheMarque}
            className="text-encre underline decoration-encre/20 underline-offset-2 transition-colors hover:text-signal"
          >
            {article.marque}
          </a>
          {` · ${libelleCategorie(article.categorie)}`}
        </p>
        <h4
          className="mt-1 text-[15px] leading-[1.3] font-medium [overflow-wrap:anywhere]"
          translate="no"
        >
          {article.nom}
        </h4>
        {article.procheDeLaPhoto && (
          <p className="t-cote-s mt-1 text-signal">Proche de ta photo</p>
        )}
        {article.raison && (
          <p className="mt-1.5 font-serif text-[16px] leading-[1.25] italic">
            {article.raison}
          </p>
        )}
        <div className="mt-auto flex flex-wrap items-end justify-between gap-x-3 gap-y-2 pt-3">
          {article.prixEUR !== null && (
            <p>
              <span className="block text-[18px] leading-none font-medium tabular-nums">
                {EUROS.format(article.prixEUR)}
              </span>
              {article.releveLe && (
                <span className="t-cote-s mt-1 block text-graphite">
                  Prix relevé le {dateCourte(article.releveLe)}
                </span>
              )}
            </p>
          )}
          <a
            href={article.fiche}
            className="t-cote-s inline-flex min-h-11 items-center rounded-pill bg-encre px-4 text-papier transition-colors duration-240 ease-rw hover:bg-signal"
          >
            Voir la pièce
          </a>
        </div>
      </div>
    </article>
  );
}

import type { ArticleListe } from "../../lib/catalogue/types";
import { EUROS, dateCourte } from "../../lib/catalogue/options";
import { cn } from "../../lib/cn";
import { Icone } from "../Icone";

type CarteArticleProps = {
  article: ArticleListe;
  onOuvrir: (id: string) => void;
  className?: string;
};

/**
 * Carte d'une pièce du catalogue : corps blanc et image arrondie des cartes de l'Index (maquette 1237:1092),
 * marque en capitales mono, nom, prix en Display et date du relevé comme les pièces du Dressing (1235:934).
 * Un clic ouvre la fiche de la pièce ; le lien vers la marque est dans la fiche.
 */
export function CarteArticle({
  article: a,
  onOuvrir,
  className,
}: CarteArticleProps) {
  return (
    <article className={cn("h-full", className)}>
      <button
        type="button"
        onClick={() => onOuvrir(a.id)}
        aria-label={`${a.marque} — ${a.nom}${a.prixEUR != null ? `, ${EUROS.format(a.prixEUR)}` : ""}`}
        className="group flex h-full w-full cursor-pointer flex-col rounded-[22px] bg-blanc/97 p-3 text-left text-encre shadow-repos transition-[translate,box-shadow] duration-240 ease-rw hover:-translate-y-1 hover:shadow-levee md:p-4"
      >
        <div className="relative aspect-[4/5] w-full overflow-hidden rounded-[14px] bg-papier">
          {a.image && (
            <img
              src={a.image}
              alt=""
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              className="absolute inset-0 size-full object-cover transition-transform duration-500 ease-rw group-hover:scale-[1.03]"
            />
          )}
          <span className="absolute top-2.5 left-2.5 rounded-pill border border-blanc/70 bg-blanc/35 px-3 py-1.5 font-mono text-[10px] tracking-[0.06em] text-encre uppercase backdrop-blur-[5px]">
            {a.categorie}
          </span>
          {!a.dispo && (
            <span className="absolute right-2.5 bottom-2.5 rounded-pill bg-encre/80 px-2.5 py-1 font-mono text-[10px] tracking-[0.06em] text-papier uppercase">
              Épuisé
            </span>
          )}
        </div>
        <div className="flex flex-1 flex-col px-1 pt-3.5 md:pt-4">
          <p className="truncate font-mono text-[10px] tracking-[0.06em] text-graphite uppercase md:text-[11px]">
            {a.marque}
          </p>
          <h3
            className="mt-1.5 line-clamp-2 text-[15px] leading-[1.25] font-semibold md:text-[17px]"
            translate="no"
          >
            {a.nom}
          </h3>
          <div className="mt-auto flex items-end justify-between gap-2 pt-3">
            <p className="flex flex-wrap items-baseline gap-x-2">
              <span className="font-display text-[20px] font-extrabold tracking-[-0.03em] tabular-nums md:text-[24px]">
                {a.prixEUR != null ? EUROS.format(a.prixEUR) : "—"}
              </span>
              {a.releveLe && (
                <span className="font-mono text-[10px] text-graphite">
                  relevé le {dateCourte(a.releveLe)}
                </span>
              )}
            </p>
            <span
              aria-hidden
              className="hidden size-[38px] shrink-0 place-items-center rounded-full border-[1.2px] border-encre transition-colors duration-240 ease-rw group-hover:bg-encre group-hover:text-papier sm:grid"
            >
              <Icone nom="fleche" taille={16} />
            </span>
          </div>
        </div>
      </button>
    </article>
  );
}

import type { CSSProperties } from "react";
import { MARQUES } from "../../data/brands";
import { dateCourte, formatPrix, type Produit } from "../../data/dressing";
import { cn } from "../../lib/cn";
import { lienMarque } from "../../lib/liens";

const SLUG_MARQUE = new Map(MARQUES.map((m) => [m.id, m.slug]));
export const ficheMarque = (p: Pick<Produit, "brandId">) => {
  const slug = p.brandId !== null ? SLUG_MARQUE.get(p.brandId) : undefined;
  return slug ? lienMarque(slug) : undefined;
};

/**
 * Carte produit du Dressing : image officielle, marque (→ fiche rework°), nom exact, couleur, prix constaté et date,
 * bouton « Voir la pièce ↗ » vers la page produit officielle. Toutes les données viennent de products.json.
 */
export function CartePiece({
  produit,
  compacte,
  variante,
  libelleBouton = "Voir la pièce ↗",
  raison,
  className,
  style,
}: {
  produit: Pick<
    Produit,
    | "brandId"
    | "brandName"
    | "name"
    | "color"
    | "price"
    | "checkedAt"
    | "url"
    | "img"
  > & { retailer?: string; horsArchive?: boolean };
  compacte?: boolean;
  /** « fiche » : carte aérée de la fiche tenue, posée dans la carte blanche de la pièce (maquette 13.4) */
  variante?: "fiche";
  libelleBouton?: string;
  raison?: string;
  className?: string;
  style?: CSSProperties;
}) {
  const fiche = ficheMarque(produit);
  if (variante === "fiche")
    return (
      <article className={cn("flex flex-col gap-3 text-encre md:flex-row md:items-center md:gap-5", className)} style={style}>
        <div className="flex items-center gap-3.5 md:flex-1 md:gap-5">
          <a
            href={produit.url}
            target="_blank"
            rel="noopener noreferrer"
            tabIndex={-1}
            aria-hidden
            className="relative block h-[112px] w-[92px] shrink-0 overflow-hidden rounded-[16px] bg-papier md:h-[140px] md:w-[120px]"
          >
            {produit.img && (
              <img src={produit.img} alt="" loading="lazy" decoding="async" className="absolute inset-0 size-full object-contain" />
            )}
          </a>
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <p className="font-mono text-[12px] font-medium tracking-[0.08em] text-graphite uppercase">
              {fiche ? (
                <a href={fiche} className="underline decoration-graphite/30 underline-offset-2 transition-colors hover:text-signal-texte">
                  {produit.brandName}
                </a>
              ) : (
                produit.brandName
              )}
              {produit.horsArchive && " · hors archive"}
            </p>
            <h4 className="text-[17px] leading-[1.2] font-semibold md:text-[20px]" translate="no">
              {produit.name}
            </h4>
            <p className="text-[14px] text-graphite">{produit.color}</p>
            <p className="flex flex-wrap items-baseline gap-x-2.5">
              <span className="font-display text-[24px] font-extrabold tracking-[-0.03em] tabular-nums md:text-[28px]">
                {formatPrix(produit.price)}
              </span>
              <span className="font-mono text-[11px] text-graphite">
                constaté le {dateCourte(produit.checkedAt)}
                {produit.retailer && ` · chez ${produit.retailer}`}
              </span>
            </p>
          </div>
        </div>
        <a
          href={produit.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-pill border-[1.2px] border-encre px-[18px] text-[14px] font-medium text-encre transition-colors duration-240 ease-rw hover:bg-encre hover:text-blanc md:bg-encre md:text-blanc md:hover:bg-signal md:hover:border-signal"
        >
          {libelleBouton}
        </a>
      </article>
    );
  return (
    <article
      className={cn(
        "flex gap-4 rounded-[22px] border border-encre/8 bg-blanc p-3 pr-4 text-encre shadow-repos",
        compacte && "flex-col gap-3 pr-3",
        className,
      )}
      style={style}
    >
      <a
        href={produit.url}
        target="_blank"
        rel="noopener noreferrer"
        className={cn(
          "relative block shrink-0 overflow-hidden rounded-[14px] bg-papier",
          compacte
            ? "aspect-[4/5] w-full"
            : "aspect-[4/5] w-[104px] md:w-[120px]",
        )}
        tabIndex={-1}
        aria-hidden
      >
        {produit.img && (
          <img
            src={produit.img}
            alt=""
            loading="lazy"
            decoding="async"
            className="absolute inset-0 size-full object-contain"
          />
        )}
      </a>
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="t-cote-s text-graphite">
          {fiche ? (
            <a
              href={fiche}
              className="text-encre underline decoration-encre/20 underline-offset-2 transition-colors hover:text-signal"
            >
              {produit.brandName}
            </a>
          ) : (
            <span className="text-encre">{produit.brandName}</span>
          )}
          {produit.horsArchive && " · hors archive"}
        </p>
        <h4
          className="mt-1 text-[15px] leading-[1.3] font-medium"
          translate="no"
        >
          {produit.name}
        </h4>
        <p className="mt-0.5 text-[13px] text-graphite">{produit.color}</p>
        {raison && (
          <p className="mt-1.5 font-serif text-[16px] leading-[1.25] italic">
            {raison}
          </p>
        )}
        <div className="mt-auto flex flex-wrap items-end justify-between gap-x-3 gap-y-2 pt-3">
          <p>
            <span className="block text-[18px] leading-none font-medium tabular-nums">
              {formatPrix(produit.price)}
            </span>
            <span className="t-cote-s mt-1 block text-graphite">
              Prix constaté le {dateCourte(produit.checkedAt)}
              {produit.retailer && ` · chez ${produit.retailer}`}
            </span>
          </p>
          <a
            href={produit.url}
            target="_blank"
            rel="noopener noreferrer"
            className="t-cote-s inline-flex min-h-11 items-center rounded-pill bg-encre px-4 text-papier transition-colors duration-240 ease-rw hover:bg-signal"
          >
            {libelleBouton}
          </a>
        </div>
      </div>
    </article>
  );
}

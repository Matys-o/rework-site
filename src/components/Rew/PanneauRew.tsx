import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { cn } from "../../lib/cn";
import {
  LONGUEUR_MAX,
  MESSAGES_ERREUR,
  rew,
  texteAttente,
  useRew,
  type Tour,
} from "../../lib/rew/client";
import { NOMS_UNIVERS } from "../../lib/rew/types";
import { lenis } from "../../lib/mouvement";
import { Icone } from "../Icone";
import { CarteRew, Orbe } from "./CarteRew";
import { CartePiece } from "../Dressing/CartePiece";
import { CarteArticleRew } from "./CarteArticleRew";
import { PRODUIT_PAR_ID } from "../../data/dressing";

export const ACCUEIL_REW =
  "Salut, moi c'est REW. Tu cherches quelque chose de précis, un nouvel artiste, ou ta prochaine obsession ? Dis-moi ce que tu aimes, je te trouve les références qui valent le coup.";
const SUGGESTIONS = [
  "Trouver un cadeau",
  "Découvrir des marques",
  "Mon prochain album",
  "Soirée film",
  "Explorer une esthétique",
];

function Bulle({ children, moi }: { children: ReactNode; moi?: boolean }) {
  return (
    <div
      className={cn(
        "rew-apparition max-w-[88%] rounded-[20px] px-4 py-3 text-[15px] leading-[1.45]",
        moi
          ? "self-end rounded-br-[6px] bg-encre text-papier"
          : "self-start rounded-bl-[6px] bg-blanc text-carbone shadow-repos",
      )}
    >
      {children}
    </div>
  );
}

function TourRew({ tour, dernier }: { tour: Tour; dernier: boolean }) {
  if (tour.role === "user")
    return (
      <div className="flex flex-col items-end gap-1.5 self-end">
        {tour.photo && (
          <img
            src={tour.photo}
            alt="Photo envoyée à REW"
            className="rew-apparition max-h-40 max-w-[60%] rounded-[16px] rounded-br-[6px] object-cover"
          />
        )}
        <Bulle moi>{tour.texte}</Bulle>
      </div>
    );
  if (tour.role === "erreur")
    return (
      <div className="rew-apparition flex flex-col items-start gap-3 self-start rounded-[20px] border border-signal/30 bg-blanc px-4 py-3">
        <p className="text-[15px] leading-[1.45] text-carbone">
          {MESSAGES_ERREUR[tour.code]}
        </p>
        {dernier && !["limite", "trop-long", "refus"].includes(tour.code) && (
          <button
            type="button"
            onClick={() => rew.reessayer()}
            className="t-cote-s cursor-pointer rounded-pill bg-encre px-4 py-2 text-papier transition-colors duration-240 ease-rw hover:bg-signal"
          >
            Réessayer
          </button>
        )}
      </div>
    );
  const r = tour.reponse;
  let carte = 0;
  return (
    <div className="flex flex-col gap-4">
      {r.message && <Bulle>{r.message}</Bulle>}
      {r.sections.map((s, i) => (
        <section key={s.univers} className="flex flex-col gap-2.5">
          <h3 className="t-cote-s text-signal">
            {String(i + 1).padStart(2, "0")} — {NOMS_UNIVERS[s.univers]}
          </h3>
          {s.cartes.map((c) => (
            <CarteRew
              key={c.id}
              carte={c}
              className="rew-apparition"
              style={{ animationDelay: `${carte++ * 80}ms` } as CSSProperties}
            />
          ))}
        </section>
      ))}
      {!!r.tenues?.length && (
        <section className="flex flex-col gap-2.5">
          <h3 className="t-cote-s text-signal">
            {String(r.sections.length + 1).padStart(2, "0")} — Dressing
          </h3>
          {r.tenues.map((t) => (
            <a
              key={t.slug}
              href={t.fiche}
              className="rew-apparition group/tenue flex gap-4 rounded-[22px] border border-encre/8 bg-blanc p-3 pr-4 shadow-repos transition-shadow duration-240 ease-rw hover:shadow-levee"
              style={{ animationDelay: `${carte++ * 80}ms` } as CSSProperties}
            >
              <span className="relative block aspect-[4/5] w-[96px] shrink-0 overflow-hidden rounded-[14px] bg-brume">
                {t.image && (
                  <img
                    src={t.image}
                    alt=""
                    loading="lazy"
                    className="absolute inset-0 size-full object-cover"
                  />
                )}
              </span>
              <span className="flex min-w-0 flex-col">
                <span className="t-cote-s text-graphite">
                  Tenue {t.genre} · de {t.fourchette.min} € à {t.fourchette.max}{" "}
                  €
                </span>
                <span className="mt-1 text-[16px] font-medium">{t.style}</span>
                {t.raison && (
                  <span className="mt-1 font-serif text-[16px] leading-[1.25] italic">
                    {t.raison}
                  </span>
                )}
                <span className="t-cote-s mt-auto pt-2 text-encre group-hover/tenue:text-signal">
                  Voir la tenue →
                </span>
              </span>
            </a>
          ))}
        </section>
      )}
      {!!r.produits?.length && (
        <section className="flex flex-col gap-2.5">
          <h3 className="t-cote-s text-signal">
            {String(r.sections.length + (r.tenues?.length ? 2 : 1)).padStart(
              2,
              "0",
            )}{" "}
            — Pièces
          </h3>
          {r.produits.map((p) => (
            <CartePiece
              key={p.id}
              produit={PRODUIT_PAR_ID.get(p.id) ?? { ...p, brandId: null }}
              raison={p.raison}
              className="rew-apparition"
              style={{ animationDelay: `${carte++ * 80}ms` } as CSSProperties}
            />
          ))}
        </section>
      )}
      {!!r.articles?.length && (
        <section className="flex flex-col gap-2.5">
          <h3 className="t-cote-s text-signal">
            {String(
              r.sections.length +
                (r.tenues?.length ? 1 : 0) +
                (r.produits?.length ? 1 : 0) +
                1,
            ).padStart(2, "0")}{" "}
            — En vente chez les marques
          </h3>
          {r.articles.map((a) => (
            <CarteArticleRew
              key={a.id}
              article={a}
              className="rew-apparition"
              style={{ animationDelay: `${carte++ * 80}ms` } as CSSProperties}
            />
          ))}
        </section>
      )}
      {(r.conclusion || r.question) && (
        <Bulle>{[r.conclusion, r.question].filter(Boolean).join(" ")}</Bulle>
      )}
      {(r.sections.length > 0 ||
        !!r.tenues?.length ||
        !!r.produits?.length ||
        !!r.articles?.length) && <Affiner />}
    </div>
  );
}

/** Boutons pour affiner : un clic relance la conversation avec la consigne, sans rien taper */
const AFFINER = [
  "Moins cher",
  "Plus sobre",
  "Plus technique",
  "Que du Dressing",
  "3 de plus",
];
function Affiner() {
  const { enCours } = useRew();
  return (
    <div className="flex flex-col gap-2">
      <p className="t-cote-s text-graphite">Affiner</p>
      <div className="flex flex-wrap gap-2">
        {AFFINER.map((a) => (
          <button
            key={a}
            type="button"
            disabled={enCours}
            onClick={() => void rew.envoyer(a)}
            className="min-h-11 cursor-pointer rounded-pill border border-encre bg-blanc px-3.5 py-2 text-[13px] font-medium text-encre transition-colors duration-240 ease-rw hover:bg-encre hover:text-papier disabled:cursor-not-allowed disabled:opacity-40 md:min-h-0"
          >
            {a}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Attente : le texte suit l'avancement réel (lecture, recherche, rédaction, relance) pour ne jamais sembler figé */
function Attente({
  debut,
  essai,
  long,
}: {
  debut: number;
  essai: number;
  long: boolean;
}) {
  const [maintenant, setMaintenant] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setMaintenant(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return (
    <p
      className="rew-apparition flex items-center gap-2.5 self-start text-[15px] text-graphite"
      role="status"
    >
      <Orbe taille={18} rapide />
      {texteAttente(maintenant - debut, essai, long)}
      <span className="rew-points" aria-hidden>
        <span>.</span>
        <span>.</span>
        <span>.</span>
      </span>
    </p>
  );
}

// Panneau REW : à droite (≈ 480 px) sur desktop, plein écran sur mobile. URL /rew, Échap ou retour = fermer, focus piégé.
export function PanneauRew() {
  const {
    ouvert,
    tours,
    enCours,
    essai,
    debut,
    long,
    brouillon,
    ouverture,
    photo,
  } = useRew();
  const panneauRef = useRef<HTMLDivElement>(null);
  const champRef = useRef<HTMLTextAreaElement>(null);
  const fichierRef = useRef<HTMLInputElement>(null);
  const [erreurPhoto, setErreurPhoto] = useState("");
  const [survol, setSurvol] = useState(false);

  /** Photo choisie, collée ou glissée : réduite dans le navigateur, puis jointe au prochain message */
  const joindre = async (fichier: File | undefined | null) => {
    if (!fichier) return;
    setErreurPhoto((await rew.joindrePhoto(fichier)) ?? "");
    champRef.current?.focus({ preventScroll: true });
  };
  const filRef = useRef<HTMLDivElement>(null);
  const declencheur = useRef<Element | null>(null);

  useEffect(() => {
    if (!ouvert) return;
    declencheur.current = document.activeElement;
    document.documentElement.style.overflow = "hidden";
    lenis.arreter();
    const surTouche = (e: KeyboardEvent) => {
      if (e.key === "Escape") rew.fermer();
      if (e.key !== "Tab" || !panneauRef.current) return;
      const focusables = panneauRef.current.querySelectorAll<HTMLElement>(
        "a[href], button:not([disabled]), textarea, input",
      );
      const premier = focusables[0];
      const dernier = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === premier) {
        e.preventDefault();
        dernier.focus();
      } else if (!e.shiftKey && document.activeElement === dernier) {
        e.preventDefault();
        premier.focus();
      }
    };
    window.addEventListener("keydown", surTouche);
    return () => {
      document.documentElement.style.overflow = "";
      lenis.reprendre();
      window.removeEventListener("keydown", surTouche);
      (declencheur.current as HTMLElement | null)?.focus?.();
    };
  }, [ouvert]);

  // Chaque ouverture : curseur dans le champ
  useEffect(() => {
    if (ouvert)
      requestAnimationFrame(() =>
        champRef.current?.focus({ preventScroll: true }),
      );
  }, [ouverture]);

  // Nouveau message : on descend en bas du fil
  useEffect(() => {
    filRef.current?.scrollTo({
      top: filRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [tours.length, enCours]);

  const envoyer = () => void rew.envoyer(brouillon);

  return (
    <div
      aria-hidden={!ouvert}
      className={cn(
        "fixed inset-0 z-[70] transition-[visibility] duration-300",
        ouvert ? "visible" : "invisible",
      )}
    >
      <button
        type="button"
        tabIndex={-1}
        aria-label="Fermer REW"
        onClick={() => rew.fermer()}
        className={cn(
          "absolute inset-0 cursor-default bg-encre/30 transition-opacity duration-300 ease-rw",
          ouvert ? "opacity-100" : "opacity-0",
        )}
      />
      <div
        ref={panneauRef}
        role="dialog"
        aria-modal="true"
        aria-label="REW, ton curateur culturel"
        data-lenis-prevent
        className={cn(
          "absolute inset-y-0 right-0 flex w-full flex-col overflow-hidden bg-papier shadow-levee transition-transform duration-400 ease-rw sm:w-[480px] sm:rounded-l-dossier",
          ouvert ? "translate-x-0" : "translate-x-full",
        )}
      >
        {/* En-tête noir : orbe, REW, Your cultural curator. */}
        <header className="relative isolate flex items-center gap-3.5 overflow-hidden bg-encre px-5 py-4 text-papier">
          <span
            aria-hidden
            className="absolute -top-16 -left-10 -z-10 size-40 rounded-full bg-aura-mode/45 blur-[60px]"
          />
          <span
            aria-hidden
            className="absolute -right-10 -bottom-20 -z-10 size-44 rounded-full bg-aura-digital/40 blur-[60px]"
          />
          <Orbe taille={38} rapide={enCours} />
          <div className="min-w-0 flex-1">
            <p className="font-display text-[26px] leading-none font-extrabold tracking-[-0.04em]">
              REW
            </p>
            <p className="mt-0.5 font-serif text-[16px] leading-none text-papier/80 italic">
              Your cultural curator.
            </p>
          </div>
          {tours.length > 0 && (
            <button
              type="button"
              onClick={() => rew.nouvelle()}
              className="t-cote-s cursor-pointer rounded-pill border border-papier/25 px-3 py-2 transition-colors duration-240 ease-rw hover:bg-papier hover:text-encre"
            >
              Nouvelle conversation
            </button>
          )}
          <button
            type="button"
            onClick={() => rew.fermer()}
            aria-label="Fermer"
            className="grid size-11 cursor-pointer place-items-center rounded-pill transition-colors duration-240 ease-rw hover:bg-papier/15"
          >
            <Icone nom="fermer" taille={20} />
          </button>
        </header>

        {/* Fil */}
        <div
          ref={filRef}
          aria-live="polite"
          aria-busy={enCours}
          className="flex flex-1 flex-col gap-4 overflow-y-auto overscroll-contain px-4 py-5 sm:px-5"
        >
          <Bulle>{ACCUEIL_REW}</Bulle>
          {tours.length === 0 && (
            <ul className="flex flex-wrap gap-2" aria-label="Suggestions">
              {SUGGESTIONS.map((s) => (
                <li key={s}>
                  <button
                    type="button"
                    onClick={() => void rew.envoyer(s)}
                    className="t-cote-s cursor-pointer rounded-pill border border-encre/15 bg-blanc px-3.5 py-2.5 transition-colors duration-240 ease-rw hover:border-encre"
                  >
                    {s}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {tours.map((t, i) => (
            <TourRew key={i} tour={t} dernier={i === tours.length - 1} />
          ))}
          {enCours && <Attente debut={debut} essai={essai} long={long} />}
        </div>

        {/* Saisie */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            envoyer();
          }}
          // Glisser-déposer une photo sur la zone de saisie
          onDragOver={(e) => {
            if (!e.dataTransfer.types.includes("Files")) return;
            e.preventDefault();
            setSurvol(true);
          }}
          onDragLeave={() => setSurvol(false)}
          onDrop={(e) => {
            if (!e.dataTransfer.files.length) return;
            e.preventDefault();
            setSurvol(false);
            void joindre(e.dataTransfer.files[0]);
          }}
          className="border-t border-encre/10 bg-papier px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] sm:px-5"
        >
          {photo && (
            <div className="rew-apparition mb-2 flex items-center gap-3">
              <div className="relative">
                <img
                  src={photo.apercu}
                  alt="Photo jointe"
                  className="size-16 rounded-[14px] border border-encre/10 object-cover"
                />
                <button
                  type="button"
                  onClick={() => rew.retirerPhoto()}
                  aria-label="Retirer la photo"
                  className="absolute -top-2 -right-2 grid size-7 cursor-pointer place-items-center rounded-full bg-encre text-papier transition-colors duration-240 ease-rw hover:bg-signal"
                >
                  <Icone nom="fermer" taille={12} />
                </button>
              </div>
              <p className="text-[13px] leading-[1.35] text-graphite">
                REW cherchera des pièces proches de ta photo. Ajoute un mot si
                tu veux préciser (budget, couleur, la pièce qui t'intéresse).
              </p>
            </div>
          )}
          {erreurPhoto && (
            <p
              role="alert"
              className="mb-2 text-[13px] leading-[1.35] text-signal-texte"
            >
              {erreurPhoto}
            </p>
          )}
          <input
            ref={fichierRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/heic,image/heif,image/avif"
            className="sr-only"
            tabIndex={-1}
            aria-hidden
            onChange={(e) => {
              void joindre(e.target.files?.[0]);
              e.target.value = ""; // permet de rechoisir la même photo
            }}
          />
          <div
            className={cn(
              "flex items-end gap-2 rounded-[26px] border bg-blanc p-1.5 pl-1.5 focus-within:border-signal",
              survol ? "border-signal border-dashed" : "border-encre/15",
            )}
          >
            <button
              type="button"
              onClick={() => fichierRef.current?.click()}
              disabled={enCours}
              aria-label={photo ? "Changer de photo" : "Joindre une photo"}
              title="Joindre une photo"
              className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full text-encre transition-colors duration-240 ease-rw hover:bg-papier disabled:cursor-default disabled:opacity-35"
            >
              <Icone nom="photo" taille={20} />
            </button>
            <label htmlFor="rew-champ" className="sr-only">
              Ton message à REW
            </label>
            <textarea
              id="rew-champ"
              ref={champRef}
              rows={1}
              value={brouillon}
              maxLength={LONGUEUR_MAX}
              onChange={(e) => rew.setBrouillon(e.target.value)}
              // Coller une image (capture d'écran, photo copiée) la joint au message
              onPaste={(e) => {
                const image = [...e.clipboardData.files].find((f) =>
                  f.type.startsWith("image/"),
                );
                if (!image) return;
                e.preventDefault();
                void joindre(image);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  envoyer();
                }
              }}
              placeholder={
                photo
                  ? "Précise si tu veux (facultatif)…"
                  : "Dis à REW ce que tu cherches, ou envoie une photo…"
              }
              className="max-h-32 min-h-11 flex-1 resize-none bg-transparent py-2.5 text-[16px] leading-[1.4] outline-none placeholder:text-graphite [field-sizing:content]"
            />
            <button
              type="submit"
              disabled={(!brouillon.trim() && !photo) || enCours}
              aria-label="Envoyer"
              className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full bg-encre text-papier transition-colors duration-240 ease-rw hover:bg-signal disabled:cursor-default disabled:opacity-35 disabled:hover:bg-encre"
            >
              <span aria-hidden className="text-[18px] leading-none">
                ↑
              </span>
            </button>
          </div>
          <p className="mt-2 flex justify-between gap-3 text-[12px] leading-[1.35] text-graphite">
            <span>
              REW est une IA : ses suggestions peuvent se tromper. Tes messages
              et tes photos ne sont pas conservés.
            </span>
            {brouillon.length > LONGUEUR_MAX - 80 && (
              <span className="shrink-0 tabular-nums">
                {brouillon.length}/{LONGUEUR_MAX}
              </span>
            )}
          </p>
        </form>
      </div>
    </div>
  );
}

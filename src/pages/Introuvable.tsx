import { useState, type FormEvent } from "react";
import { Bouton } from "../components/Bouton";
import { Nav } from "../components/Nav";
import { MARQUES } from "../data/brands";
import { REFERENCES, UNIVERS } from "../data/archive";
import { LIENS } from "../lib/liens";
import { navigation } from "../lib/mouvement";
import { useMeta } from "../lib/useMeta";
import { metaIntrouvable } from "../lib/meta";

// Fond : un mur d'images de l'archive à 22 % d'opacité, fondu vers le papier (maquette 13.2).
// Images locales uniquement, tirées une fois par visite ; décoratif (aria-hidden).
const HAUTEURS = [300, 240, 340];
const FOND = MARQUES.filter((m) => m.image?.startsWith("/") && !m.video);
function tirerFond(n: number) {
  const copie = [...FOND];
  for (let i = copie.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copie[i], copie[j]] = [copie[j], copie[i]];
  }
  return copie.slice(0, n);
}

/** Page 404 : l'adresse demandée n'existe pas (prérendue en dist/404.html, statut 404 sur Cloudflare Pages) */
export default function Introuvable() {
  useMeta(metaIntrouvable());
  const [fond] = useState(() => tirerFond(18));
  const [q, setQ] = useState("");
  const autres = REFERENCES.length;

  const chercher = (e: FormEvent) => {
    e.preventDefault();
    const t = q.trim();
    navigation.aller(
      t ? `/index?q=${encodeURIComponent(t)}#recherche` : LIENS.recherche,
    );
  };

  return (
    <>
      <Nav />
      <main className="relative min-h-svh overflow-hidden bg-papier">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 grid grid-cols-3 gap-1.5 px-2 sm:grid-cols-4 lg:grid-cols-6 lg:gap-3.5"
        >
          {[0, 1, 2, 3, 4, 5].map((c) => (
            <div
              key={c}
              className={
                c > 2
                  ? "hidden sm:flex flex-col gap-1.5 lg:gap-3.5"
                  : "flex flex-col gap-1.5 lg:gap-3.5"
              }
              style={{ marginTop: [-60, -120, -20, -90, -40, -140][c] }}
            >
              {fond.slice(c * 3, c * 3 + 3).map((m, i) => (
                <img
                  key={m.id}
                  src={m.image}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  className="w-full rounded-[14px] object-cover opacity-22 lg:rounded-[18px]"
                  style={{
                    height: `clamp(170px, 22vw, ${HAUTEURS[(c + i) % 3]}px)`,
                  }}
                />
              ))}
            </div>
          ))}
          <div className="absolute inset-0 bg-gradient-to-b from-papier/0 to-papier to-45% lg:to-75%" />
        </div>

        <div className="relative mx-auto flex min-h-svh max-w-[840px] items-start px-3 pt-[190px] pb-16 lg:items-center lg:pt-[120px]">
          <section className="verre flex w-full flex-col items-start gap-4 rounded-[28px] !bg-blanc/75 px-6 py-7 lg:items-center lg:gap-[22px] lg:rounded-[36px] lg:!bg-blanc/70 lg:px-14 lg:py-12 lg:text-center">
            <p className="t-cote-m text-[12px] text-signal-texte lg:flex lg:items-center lg:gap-2 lg:rounded-pill lg:bg-blanc lg:px-3.5 lg:py-2 lg:text-encre">
              <span
                aria-hidden
                className="hidden size-2 rounded-full bg-signal lg:inline-block"
              />
              Erreur 404 · R°404
            </p>
            <h1 className="font-display text-[38px] leading-[0.95] font-extrabold tracking-[-0.04em] text-balance lg:text-[60px]">
              Cette page n'est pas dans l'archive.
            </h1>
            <p className="font-serif text-[22px] italic lg:text-[32px]">
              Mais {autres} autres références y sont.
            </p>

            <form
              role="search"
              onSubmit={chercher}
              className="flex h-[52px] w-full items-center justify-between gap-2 rounded-pill bg-blanc py-1.5 pr-1.5 pl-[18px] lg:h-[60px] lg:max-w-[620px] lg:py-2 lg:pr-2 lg:pl-6"
            >
              <label htmlFor="chercher-404" className="sr-only">
                Chercher dans l'archive
              </label>
              <input
                id="chercher-404"
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Cherche une marque, un film, un artiste…"
                className="min-w-0 flex-1 bg-transparent text-[15px] text-encre outline-none placeholder:text-graphite lg:text-[16px]"
              />
              <button
                type="submit"
                aria-label="Chercher"
                className="flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-pill bg-encre text-blanc transition-colors duration-240 ease-rw hover:bg-signal lg:size-11"
              >
                →
              </button>
            </form>

            <nav
              aria-label="Univers"
              className="flex flex-wrap gap-2 lg:justify-center"
            >
              {UNIVERS.map((u) => (
                <a
                  key={u.id}
                  href={u.lien}
                  className="flex min-h-11 items-center gap-2 rounded-pill border border-brume bg-blanc px-4 text-[13px] font-medium text-encre transition-colors duration-240 ease-rw hover:border-encre lg:text-[14px]"
                >
                  <span
                    aria-hidden
                    className="size-[9px] rounded-full"
                    style={{ backgroundColor: u.couleur }}
                  />
                  {u.titre}
                </a>
              ))}
            </nav>

            <div className="flex w-full flex-col gap-3 lg:w-auto lg:flex-row">
              <Bouton href="/" className="w-full justify-center lg:w-auto">
                Retour à l'accueil
              </Bouton>
              <Bouton
                type="contour"
                href={LIENS.hasard}
                className="w-full justify-center lg:w-auto"
              >
                Une marque au hasard
              </Bouton>
            </div>
            <p className="t-cote-s hidden text-graphite lg:block">
              L'adresse demandée n'existe pas ou a changé.
            </p>
          </section>
        </div>
      </main>
    </>
  );
}

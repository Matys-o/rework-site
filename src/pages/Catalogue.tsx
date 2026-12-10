import { ApercuCatalogue } from "../components/ApercuCatalogue";
import { Bouton } from "../components/Bouton";
import { EnTetePage } from "../components/EnTetePage";
import { Conteneur } from "../components/Grille";
import { Footer } from "../components/Footer";
import { Nav } from "../components/Nav";
import { LIENS } from "../lib/liens";
import { metaCatalogue } from "../lib/meta";
import { useMeta } from "../lib/useMeta";

const META = metaCatalogue();

/**
 * Catalogue d'articles des marques mode (phase 4 du chantier, voir docs/catalogue.md).
 * Page d'attente tant que le catalogue n'est pas branché : filtres, grille et recherche par photo viendront ici.
 */
export default function Catalogue() {
  useMeta(META);
  return (
    <>
      <Nav />
      <main className="overflow-x-clip">
        <EnTetePage
          pastille="Version provisoire"
          titre="Catalogue"
          texte="Les pièces des marques de l'archive au même endroit, par couleur, taille ou prix. Les prix sont relevés chaque nuit sur les sites des marques : chaque pièce renvoie à sa page d'origine."
        >
          <div className="mt-8 flex flex-wrap gap-3">
            <Bouton href={LIENS.dressing} type="encre">Voir le Dressing</Bouton>
            <Bouton href={LIENS.index} type="contour">
              Parcourir les marques
            </Bouton>
          </div>
        </EnTetePage>
        {/* Version provisoire : fichiers locaux en développement, API /api/articles (D1) en production. */}
        <Conteneur className="mt-12 md:mt-16">
          <ApercuCatalogue />
        </Conteneur>
        <div className="h-16 md:h-24" />
      </main>
      <Footer />
    </>
  );
}

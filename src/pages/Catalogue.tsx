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
          pastille="En préparation"
          titre="Catalogue"
          texte="Bientôt, les pièces des marques de l'archive au même endroit : par couleur, taille, prix ou à partir d'une photo. En attendant, le Dressing propose des tenues pièce par pièce."
        >
          <div className="mt-8 flex flex-wrap gap-3">
            <Bouton href={LIENS.dressing} type="encre">Voir le Dressing</Bouton>
            <Bouton href={LIENS.index} type="contour">
              Parcourir les marques
            </Bouton>
          </div>
        </EnTetePage>
        {/* Aperçu provisoire des articles normalisés : en développement seulement, absent du build. */}
        {import.meta.env.DEV && (
          <Conteneur className="mt-12 md:mt-16">
            <ApercuCatalogue />
          </Conteneur>
        )}
        <div className="h-16 md:h-24" />
      </main>
      <Footer />
    </>
  );
}

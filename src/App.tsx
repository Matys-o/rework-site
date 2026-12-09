import { MotionConfig } from "motion/react";
import { lazy, Suspense } from "react";
import {
  BrowserRouter,
  Route,
  Routes,
  useLocation,
} from "react-router";
import { Defilement } from "./components/Defilement";
import { FpsMetre } from "./components/FpsMetre";
import IntroRework from "./components/IntroRework/IntroRework";
import { Navigation } from "./components/Navigation";
import { RouteRew } from "./components/Rew/RouteRew";
import { BoutonRew } from "./components/Rew/BoutonRew";
import Dressing, { SelectionsPage, TenuePage } from "./pages/Dressing";
import Catalogue from "./pages/Catalogue";
import { PanneauRew } from "./components/Rew/PanneauRew";
import Accueil from "./pages/Accueil";
import Introuvable from "./pages/Introuvable";
import Confidentialite, { InscriptionConfirmee } from "./pages/Confidentialite";
import Hasard from "./pages/Hasard";
import Index from "./pages/Index";
import Manifeste from "./pages/Manifeste";
import MarquePage from "./pages/MarquePage";
import Trios, { TrioPage } from "./pages/Trios";
import { MusiqueAccueil, MusiqueAlbums, MusiqueArtistes, MusiqueGenres } from "./pages/Musique";
import { ArtistePage, GenrePage, SortiePage } from "./pages/MusiqueFiche";

/** /composants : page de travail interne, chargée seulement en dev (absente du build de production) */
const Composants = import.meta.env.DEV ? lazy(() => import("./pages/Composants")) : null;

/** Une clé par chemin : chaque page est remontée (apparitions rejouées), mais pas quand seuls les filtres ?… changent */
function Pages() {
  const location = useLocation();
  return (
    <Routes location={location} key={location.pathname}>
      <Route path="/" element={<Accueil />} />
      <Route path="/index" element={<Index />} />
      <Route path="/marque/:slug" element={<MarquePage />} />
      <Route path="/manifeste" element={<Manifeste />} />
      <Route path="/hasard" element={<Hasard />} />
      <Route path="/rew" element={<RouteRew />} />
      <Route path="/musique" element={<MusiqueAccueil />} />
      <Route path="/musique/artistes" element={<MusiqueArtistes />} />
      <Route path="/musique/albums" element={<MusiqueAlbums />} />
      <Route path="/musique/genres" element={<MusiqueGenres />} />
      <Route path="/musique/artiste/:slug" element={<ArtistePage />} />
      <Route path="/musique/album/:slug" element={<SortiePage />} />
      <Route path="/musique/genre/:slug" element={<GenrePage />} />
      <Route path="/catalogue" element={<Catalogue />} />
      <Route path="/dressing" element={<Dressing />} />
      <Route path="/dressing/selections" element={<SelectionsPage />} />
      <Route path="/dressing/:slug" element={<TenuePage />} />
      <Route path="/trios" element={<Trios />} />
      <Route path="/trios/:semaine" element={<TrioPage />} />
      <Route path="/confidentialite" element={<Confidentialite />} />
      <Route path="/inscription-confirmee" element={<InscriptionConfirmee />} />
      {Composants && (
        <Route
          path="/composants"
          element={
            <Suspense fallback={null}>
              <Composants />
            </Suspense>
          }
        />
      )}
      <Route path="*" element={<Introuvable />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      {/* prefers-reduced-motion : Motion coupe aussi les animations de transform et de layout */}
      <MotionConfig reducedMotion="user">
        <Defilement />
        <Navigation />
        <Pages />
        <PanneauRew />
        <BoutonRew />
        <FpsMetre />
        {/* Intro animée : une seule fois, hors des routes */}
        <IntroRework />
      </MotionConfig>
    </BrowserRouter>
  );
}

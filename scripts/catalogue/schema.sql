-- Catalogue d'articles rework° : base Cloudflare D1 (SQLite), liée au projet Pages sous le nom CATALOGUE.
-- Créé et mis à jour par scripts/catalogue/import-d1.mjs (idempotent : CREATE … IF NOT EXISTS).
-- Un article disparu du site de la marque n'est jamais effacé : il passe en retire = 1.

CREATE TABLE IF NOT EXISTS articles (
  id          TEXT PRIMARY KEY,           -- « acne-studios-cl0197-ad4 »
  brand_id    INTEGER NOT NULL,           -- id de src/data/brands
  nom         TEXT NOT NULL,
  description TEXT,
  url         TEXT NOT NULL,              -- fiche produit chez la marque (sans lien affilié)
  categorie   TEXT NOT NULL,
  genre       TEXT,                       -- homme · femme · mixte · enfant · NULL (non précisé)
  prix        REAL,                       -- dans la devise de la boutique
  devise      TEXT,
  prix_eur    REAL,                       -- converti au taux BCE du jour du relevé
  images      TEXT,                       -- JSON : URLs d'origine des images
  miniature   TEXT,                       -- miniature webp ~400 px (recherche visuelle)
  dispo       INTEGER NOT NULL DEFAULT 1, -- au moins une taille disponible au dernier relevé
  retire      INTEGER NOT NULL DEFAULT 0, -- disparu du site de la marque
  releve_le   TEXT,                       -- date du dernier relevé où l'article était présent
  ajoute_le   TEXT,                       -- première apparition dans le catalogue (tri « nouveau »)
  recherche   TEXT,                       -- texte sans accents pour q= : marque, nom, catégorie, couleurs, matières
  melange     INTEGER NOT NULL DEFAULT 0, -- ordre « pertinence » sans requête texte : alterne les marques
  lot         TEXT                        -- identifiant de l'import qui l'a vu en dernier
);

CREATE TABLE IF NOT EXISTS article_couleurs (
  article_id TEXT NOT NULL,
  nom        TEXT,                        -- nom donné par la marque (« Light Pink »)
  famille    TEXT                         -- famille normalisée (« rose »), NULL si inconnue
);

CREATE TABLE IF NOT EXISTS article_tailles (
  article_id TEXT NOT NULL,
  label      TEXT NOT NULL,               -- libellé d'origine (« UK8 / EU42 / US9 »)
  normalisee TEXT NOT NULL,               -- « EU 42 », « M », « W32 », « TU »…
  dispo      INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS article_matieres (
  article_id TEXT NOT NULL,
  matiere    TEXT NOT NULL
);

-- Métadonnées de l'import (date du dernier relevé, taux de change…)
CREATE TABLE IF NOT EXISTS catalogue_meta (
  cle    TEXT PRIMARY KEY,
  valeur TEXT
);

CREATE INDEX IF NOT EXISTS idx_articles_categorie ON articles (retire, categorie);
CREATE INDEX IF NOT EXISTS idx_articles_genre ON articles (genre);
CREATE INDEX IF NOT EXISTS idx_articles_prix ON articles (prix_eur);
CREATE INDEX IF NOT EXISTS idx_articles_marque ON articles (brand_id);
CREATE INDEX IF NOT EXISTS idx_articles_dispo ON articles (dispo);
CREATE INDEX IF NOT EXISTS idx_articles_melange ON articles (retire, melange);
CREATE INDEX IF NOT EXISTS idx_articles_ajoute ON articles (retire, ajoute_le);
CREATE INDEX IF NOT EXISTS idx_couleurs_article ON article_couleurs (article_id);
CREATE INDEX IF NOT EXISTS idx_couleurs_famille ON article_couleurs (famille, article_id);
CREATE INDEX IF NOT EXISTS idx_tailles_article ON article_tailles (article_id);
CREATE INDEX IF NOT EXISTS idx_tailles_normalisee ON article_tailles (normalisee, dispo, article_id);
CREATE INDEX IF NOT EXISTS idx_matieres_article ON article_matieres (article_id);
CREATE INDEX IF NOT EXISTS idx_matieres_matiere ON article_matieres (matiere, article_id);

-- Recherche texte (q=) : index plein texte, sans accents, par préfixe (« cardi » trouve « cardigan »)
CREATE VIRTUAL TABLE IF NOT EXISTS articles_fts USING fts5 (
  id UNINDEXED,
  recherche,
  tokenize = 'unicode61 remove_diacritics 2'
);

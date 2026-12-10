# Catalogue d'articles rework°

Catalogue des pièces vendues par les marques mode de l'archive : relevé de nuit des catalogues **publics**, normalisation, base Cloudflare D1, API de recherche. Il alimente la page `/catalogue` (phase 4), la recherche par photo (phase 5) et REW (phase 6).

## Règles de collecte (non négociables)

- **robots.txt et CGU respectés.** Une marque dont les CGU interdisent la collecte automatisée est exclue (`exclu: "CGU"` dans `data/catalogue/audit.json`), quelle que soit la méthode.
- **User-Agent honnête** : `reworkbot/1.0 (+https://rework-archive.pages.dev)`.
- **1 requête par seconde au plus par domaine**, cache disque, reprise sur erreur. Shopify limite par IP sur toutes ses boutiques : les marques Shopify sont relevées l'une après l'autre.
- **Aucun contournement d'anti-bot** (challenge Cloudflare, Akamai, PerimeterX, DataDome, captcha, proxies, navigateur déguisé, lecture depuis un navigateur). Une marque qui bloque est notée « non couverte ».
- **Images** : URL d'origine, affichée avec un lien vers la marque ; miniature webp ~400 px seulement pour la recherche visuelle. Pas de republication HD.
- Pas d'achat, pas de panier, pas de lien affilié. Aucun scraping au moment où un visiteur consulte le site.

## Chaîne de traitement

```
audit.mjs ──► data/catalogue/audit.json           (phase 1 : faisabilité par marque, à relancer à la main)
extraire.mjs ──► data/catalogue/brut/<id>.json    (relevé : Shopify, WooCommerce, sitemap + JSON-LD)
normaliser.mjs ──► data/catalogue/articles/<id>.json + rapport-normalisation.json
import-d1.mjs ──► base D1 « rework-catalogue » (binding CATALOGUE)
functions/api/articles*.ts ──► /api/articles, /api/articles/facettes, /api/articles/:id
```

| Script                             | Rôle                                                                                              | Options utiles                                                   |
| ---------------------------------- | ------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| `scripts/catalogue/audit.mjs`      | Plateforme, robots.txt, CGU, devise du marché FR, anti-bot, estimation du nombre de produits      | `--marque=20` `--rejouer` `--tableau`                            |
| `scripts/catalogue/extraire.mjs`   | Relevé brut. Un relevé vide ou inférieur à la moitié du précédent ne remplace jamais le précédent | `--marque=20,39` `--max-pages=400` `--concurrence=6` `--verbeux` |
| `scripts/catalogue/normaliser.mjs` | Catégories, couleurs, tailles, matières, genre, prix EUR (taux BCE du jour)                       | `--marque=` `--images=1500` `--rapport`                          |
| `scripts/catalogue/import-d1.mjs`  | Import idempotent dans D1 (local par défaut)                                                      | `--remote` `--marque=` `--sql-seulement`                         |

Réglages manuels : `scripts/catalogue/config.mjs` (devise forcée quand `meta.json` ment ou manque, marques écartées avec la raison).

### Adaptateurs

- **Shopify** : `/products.json?limit=250&page=N`. Si la boutique en liste moins de 90 % de ce qu'annonce `meta.json` (Lemaire : 495 sur 1 040), lecture de `/collections/all/products.json`. Devise : réglage manuel, sinon `meta.json`, sinon `Shopify.currency` de l'accueil s'il n'est pas converti ; jamais d'euro supposé.
- **WooCommerce** : Store API publique, 100 par page.
- **Sitemap + JSON-LD** : sitemaps parcourus récursivement (locale FR préférée, une URL par référence), pages produit lues pour leur JSON-LD `Product` / `ProductGroup`. Incrémental : nouvelles pages d'abord, puis les plus anciennes, `--max-pages` par nuit.

## Normalisation (`scripts/catalogue/lib/normes.mjs`)

- **Catégories** (liste fermée) : t-shirt, chemise, maille, sweat, veste, manteau, pantalon, jean, short, jupe, robe, costume, chaussures, sneakers, bottes, sac, casquette / bonnet, lunettes, bijoux, accessoire, **lifestyle** (maison, livres, parfums, skate : exclu des résultats par défaut), autre. Règles FR / EN / IT / DE / japonais, dans l'ordre (la première qui correspond l'emporte). Cartes cadeaux, frais de port, échantillons, billets : écartés.
- **Couleurs** : 19 familles (noir, blanc, écru / crème, gris, beige / sable, marron, camel, kaki / olive, vert, bleu marine, bleu, bordeaux, rouge, rose, orange, jaune, violet, multicolore, métal). Source : variante, sinon tag, sinon JSON-LD, sinon nom du produit ; à défaut, **couleur dominante de l'image** (fond retiré), mémorisée dans `couleurs-images.json`.
- **Tailles** : lettres XXS–XXXL, TU ; jean W24–W44 ; EU 34–60 ; pointures EU (US / UK / cm convertis) ; tailles enfant (« 6-7 ans ») ; grilles femme UK (n + 28) et US (n + 32) vers la grille FR ; tailles japonaises 0–5 / 01–05 vers les lettres.
- **Genre** : homme, femme, mixte, enfant d'après le nom, le type, les tags, le fil d'Ariane et l'URL ; **NULL quand rien ne l'indique** (pas de « mixte » par défaut).

## Base D1

Schéma : `scripts/catalogue/schema.sql`. Tables `articles`, `article_couleurs`, `article_tailles`, `article_matieres`, `catalogue_meta`, index plein texte `articles_fts` (FTS5, sans accents, par préfixe). Index sur catégorie, genre, prix EUR, marque, disponibilité, famille, taille normalisée, matière.

- Un article absent du relevé de sa marque passe en `retire = 1`, **jamais effacé**, sauf si le relevé paraît incomplet (moins de la moitié des articles actifs) : blocage passager supposé.
- `releve_le` = dernier relevé où l'article était présent (affiché « Prix relevé le … ») ; `ajoute_le` = première apparition (tri « nouveau »).

### Mise en place (une fois)

1. `npx wrangler d1 create rework-catalogue` → noter l'identifiant.
2. Tableau de bord Cloudflare → Pages → rework-archive → Settings → Bindings → D1 : nom **`CATALOGUE`**, base `rework-catalogue` (production et préversions). Pas de `wrangler.toml` à la racine : il deviendrait la seule source de configuration du projet Pages.
3. GitHub → Settings → Secrets and variables → Actions : variable `CATALOGUE_D1_ID` ; ajouter la permission « D1 : Edit » au jeton `CLOUDFLARE_API_TOKEN`.
4. Premier import : lancer le workflow « Catalogue — relevé de nuit » à la main, ou en local `CATALOGUE_D1_ID=… CLOUDFLARE_API_TOKEN=… CLOUDFLARE_ACCOUNT_ID=… node scripts/catalogue/import-d1.mjs --remote`.

### En local

```bash
node scripts/catalogue/import-d1.mjs                        # base locale dans .wrangler/state
npm run build
npx wrangler pages dev dist --port 8788 --d1 CATALOGUE=00000000-0000-4000-8000-00000000ca7a --persist-to .wrangler/state
```

En développement Vite seul (`npm run dev`), `/catalogue` affiche un **aperçu provisoire** filtrable lu directement dans `data/catalogue/articles` (plugin `scripts/catalogue/vite-apercu.mjs`, absent du build).

## API

Toutes les réponses sont en JSON, mises en cache sur le point de présence Cloudflare (5 min, 1 h pour les facettes). Lecture seule, rien n'est journalisé hormis les erreurs.

### `GET /api/articles`

| Paramètre                                        | Valeurs                                                                                               |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| `q`                                              | recherche texte (marque, nom, catégorie, couleurs, matières), par préfixe, sans accents               |
| `categorie` `genre` `couleur` `taille` `matiere` | une ou plusieurs valeurs séparées par des virgules (`couleur=noir,gris`)                              |
| `marque`                                         | ids ou slugs (`marque=39` ou `marque=lemaire`)                                                        |
| `prixMin` `prixMax`                              | en euros                                                                                              |
| `dispo=1`                                        | seulement les articles disponibles au dernier relevé                                                  |
| `tri`                                            | `pertinence` (défaut : marques alternées, ou mot dans le nom d'abord), `prix`, `prix-desc`, `nouveau` |
| `page`                                           | 24 articles par page                                                                                  |

`genre=homme` ou `femme` inclut les pièces mixtes. Sans filtre de catégorie, `lifestyle` est exclu. Réponse : `{ total, page, parPage, articles[], facettes, prix: {min, max}, releveLe }`, où `facettes.<dimension>` donne le nombre d'articles par valeur **compte tenu des autres filtres**.

### `GET /api/articles/facettes`

Toutes les valeurs réellement présentes (couleurs, tailles, catégories, matières, genres, marques) avec leur nombre d'articles. **C'est cette liste qui alimente les filtres** : on ne propose jamais une couleur ou une taille absente du catalogue.

### `GET /api/articles/:id`

Fiche complète : photos (URL d'origine), description, couleurs, tailles disponibles ou non, matières, `releveLe`, `retire`.

## Recherche par photo (phase 5)

Sur `/catalogue`, bouton **Photo** (ou coller / déposer une image sur la page) : les pièces visuellement proches, filtres compris.

- **La photo ne quitte jamais l'appareil.** Le navigateur l'analyse avec MobileCLIP S0 (transformers.js, modèle compressé de 11,8 Mo servi par le site depuis `public/catalogue/modele/`, chargé au premier usage), réduit le résultat à 192 nombres et n'envoie que ces nombres à `POST /api/articles/visuel`. Rien n'est journalisé.
- **Index** : Cloudflare Vectorize `rework-catalogue-visuel` (192 dimensions, cosinus), binding **`VISUEL`** du projet Pages. Un vecteur par article (première photo) ; l'id complet de l'article est dans les métadonnées. 50 résultats au plus, puis D1 écarte les articles retirés et applique les filtres.
- **Pourquoi 192 dimensions** : MobileCLIP donne 512 nombres ; 24 000 × 512 = 12,3 millions de dimensions, plus que les 5 millions du plan gratuit de Vectorize. Une ACP calculée sur le catalogue (`public/catalogue/projection-clip.bin`) ramène à 192 (4,6 millions). Cette projection est **figée** : la recalculer (`--projection`) oblige à renvoyer tous les vecteurs et à redéployer le site en même temps.
- **Calcul** : `scripts/catalogue/vecteurs.mjs`. Images téléchargées comme le reste du relevé (1 requête/s par domaine, robots.txt, User-Agent reworkbot, version ~400 px quand le CDN le permet), gardées dans le cache local ; mémo des vecteurs par URL d'image dans `data/catalogue/vecteurs/` (cache GitHub Actions). Premier passage : environ 6 h, limité par le CDN Shopify ; ensuite seules les nouvelles photos sont traitées, 4 000 par nuit au plus.
- Le moteur d'exécution ONNX (WebAssembly, ~28 Mo, trop gros pour Pages) est chargé depuis le CDN jsDelivr par transformers.js ; aucune donnée du visiteur n'y transite.

```bash
node scripts/catalogue/vecteurs.mjs              # vecteurs manquants (reprise automatique)
node scripts/catalogue/vecteurs.mjs --projection # une fois : ACP 512 → 192, figée dans public/
node scripts/catalogue/vecteurs.mjs --envoyer    # NDJSON + wrangler vectorize upsert
```

## Mise à jour de nuit

`.github/workflows/catalogue-daily.yml`, chaque nuit à 03:30 UTC : extraction → normalisation → vecteurs des nouvelles photos → import D1 → envoi Vectorize. Le jeton `CLOUDFLARE_API_TOKEN` doit avoir les permissions « D1 : Edit » et « Vectorize : Edit ». Les relevés bruts et les couleurs déduites des images sont gardés d'une nuit à l'autre dans le cache GitHub Actions ; les sites à plusieurs milliers de pages (Loewe, Barbour, Nike ACG…) sont complétés au fil des nuits. Lancement manuel possible pour une ou plusieurs marques.

## Couverture et limites connues (9 décembre 2026)

- Audit : 165 marques mode, 42 couvrables proprement ; 48 bloquées par Cloudflare et non couvertes ; 13 exclues pour leurs CGU (Drôle de Monsieur, Polar, JJJJound, Patta, Kith, Bode, Craig Green, Fear of God, Amiri, Rhude, Dime, Noah, Daily Paper). Écartées : Salomon (PerimeterX), Bottega Veneta (403), Online Ceramics (URL de `brands.json` qui pointe vers une galerie de céramique).
- 23 986 articles de 37 marques importés. À reprendre : Barbour (pas de prix dans le JSON-LD), Our Legacy (le plan du site ne liste plus que 4 produits), Nike ACG (marché australien au lieu du français), Axel Arigato (9 articles), devise de Neighborhood à confirmer (USD forcé).
- `brands.json` à corriger : Maison Margiela (domaine introuvable), Yohji Yamamoto et Juun.J (erreur TLS), Online Ceramics (mauvais site).

// Dictionnaires de normalisation du catalogue : catégories, couleurs, tailles, matières, genre, exclusions.
// Tout est testé sur du texte en minuscules sans accents (voir `plat`).

export const plat = (s = "") => String(s).normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/[’`]/g, "'");

// ─── Catégories (liste fermée) ───────────────────────────────────────────────
export const CATEGORIES = ["t-shirt", "chemise", "maille", "sweat", "veste", "manteau", "pantalon", "jean", "short", "jupe", "robe", "costume", "chaussures", "sneakers", "bottes", "sac", "casquette / bonnet", "lunettes", "bijoux", "accessoire", "lifestyle", "autre"];

// L'ordre compte : la première règle qui correspond l'emporte (les bas avant « sweat », le t-shirt avant « chemise »…).
// FR / EN / IT / DE / japonais romanisé et katakana.
const R = (s) => new RegExp(s, "i");
export const REGLES_CATEGORIE = [
  ["sneakers", R(String.raw`sneakers?|trainers?|baskets?\b|running shoes?|tennis shoes?|skate shoes?|runners?\b|スニーカー|sunikka`)],
  ["bottes", R(String.raw`\bboots?\b|\bbottes?\b|bottines?|chelsea|rangers?\b|stivali|stiefel|ブーツ|butsu`)],
  ["chaussures", R(String.raw`\bshoes?\b|chaussures?|loafers?|mocassins?|derbys?\b|sandal|sandales?|\bmules?\b|slides?\b|claquettes?|clogs?\b|sabots?\b|espadrilles?|footwear|ballerines?|escarpins?|\bheels?\b|\bpumps?\b|oxfords?\b(?! ?(shirts?|chemises?|button|bd\b|cloth|weave))|slippers?|chaussons?|\btabi\b|scarpe|schuhe|シューズ|サンダル|ローファー`)],
  ["sac", R(String.raw`\bbags?\b|\bsacs?\b|\btotes?\b|backpacks?|rucksack|sac a dos|\bpouch|pochettes?|wallets?|portefeuilles?|porte-?monnaie|card ?holders?|porte-?cartes?|cardholder|clutch|crossbody|bandouliere|holdall|duffel|duffle bag|\bpurses?\b|cabas|messenger|sacoche|borsa|tasche|バッグ|baggu|リュック`)],
  ["casquette / bonnet", R(String.raw`\bcaps?\b|casquettes?|beanies?|bonnets?|\bhats?\b|chapeaux?|\bbucket\b|\bbob\b|balaclava|cagoule|headwear|snapback|visor|visiere|berets?|キャップ|ハット|kyappu`)],
  ["lunettes", R(String.raw`sunglasses|lunettes|eyewear|\bglasses\b|optical|goggles|occhiali|サングラス`)],
  ["bijoux", R(String.raw`\brings?\b|\bbagues?\b|necklaces?|colliers?|bracelets?|earrings?|boucles? d'oreilles?|pendants?|pendentifs?|jewel|jewellery|jewelry|bijou|\bchains?\b|chaines?\b|brooch|broche|cufflinks|boutons de manchette|anello|collana|リング|ネックレス`)],
  ["costume", R(String.raw`\bsuits?\b|\bcostumes?\b|tuxedo|smoking\b|abito`)],
  ["robe", R(String.raw`\bdress(es)?\b(?! shirt)|\brobes?\b(?! de chambre)|\bgowns?\b|kleid|abito lungo|one-?piece dress|ワンピース|wanpisu`)],
  ["jupe", R(String.raw`skirts?|\bjupes?\b|gonna|rock\b(?!et)|スカート|sukato`)],
  ["manteau", R(String.raw`\bcoats?\b|manteaux?|\bparkas?\b|trench|overcoat|peacoat|pea coat|caban|puffer|doudounes?|down jacket|duffle coat|cappotto|mantel|コート|\bkoto\b`)],
  ["veste", R(String.raw`jackets?|vestes?|blousons?|blazers?|bombers?|anoraks?|windbreaker|coupe-?vent|overshirt|surchemise|varsity|harrington|\bvests?\b|\bgilets? (sans manches|matelasse|doudoune)|giacca|jacke|ジャケット|ブルゾン|ベスト|jaketto|track top|shell\b`)],
  ["jean", R(String.raw`\bjeans?\b|denim (pants?|trousers?)|five[- ]pocket`)],
  ["short", R(String.raw`\bshorts?\b(?![ -]?sleeves?)|bermudas?|swim ?trunks?|maillots? de bain|swim ?shorts?|board ?shorts?|ショーツ|ハーフパンツ`)],
  ["pantalon", R(String.raw`\bpants?\b|trousers?|pantalons?|chinos?|joggers?|sweat ?pants|leggings?|\bcargos?\b|track ?pants?|jogging|slacks|pantaloni|hosen?\b|パンツ|pantsu|トラウザー|salopette|overalls?|dungarees`)],
  ["sweat", R(String.raw`sweat|hoodies?|hoody|crewneck|crew neck|zip[- ]?hood|fleece|polaire|felpa|パーカー|スウェット|\bpaka\b`)],
  ["t-shirt", R(String.raw`t-?shirts?|\btee\b|\btees\b|\btanks?\b|tank tops?|debardeurs?|\bpolos?\b|long ?sleeves?|\btops?\b|camisoles?|bodysuits?|crop tops?|henley|singlet|maglietta|Tシャツ|カットソー|tシャツ|\bl/s\b|\bs/s\b`)],
  ["maille", R(String.raw`cardigans?|\bknit|tricot|maille|\bpulls?\b|pullover|sweaters?|jumpers?|turtleneck|col roule|mock ?neck|\bgilets?\b|maglia|strick|ニット|nitto|merino|cashmere crew`)],
  ["chemise", R(String.raw`\bshirts?\b|chemises?|blouses?|button[- ]?(down|up)|camicia|hemd|シャツ|shatsu`)],
  ["accessoire", R(String.raw`\bbelts?\b|ceintures?|scarf|scarves|echarpes?|foulards?|\bgloves?\b|\bgants?\b|\bsocks?\b|chaussettes?|\bties?\b|cravates?|keychains?|key ?rings?|porte-?cles?|umbrellas?|parapluies?|bandanas?|snood|neck ?warmer|mittens?|moufles?|lanyard|\bstraps?\b|underwear|boxers?|briefs?|calecons?|\bslips?\b|bralettes?|\bbras?\b|soutien-?gorge|tour de cou|hair ?clips?|barrettes?|watch(es)?\b|montres?|stole|etole|mask|pins?\b|patch(es)?\b`)],
];

// Objets hors mode : exclus, sauf si le nom désigne clairement un vêtement ou un accessoire de mode.
export const NON_PRODUIT = R(String.raw`gift ?cards?|cartes? cadeaux?|e-?gift|gift ?certificate|bon d.achat|\bsamples?\b|echantillons?|test product|shipping|insurance|frais de port|donation|mystery box|digital download|\bdownload\b|ebook|subscription|abonnement|membership|\btickets?\b|\bbillets?\b|workshop|repair service|retouches?|alterations?`);
export const EXCLUSION = R(String.raw`gift ?cards?|cartes? cadeaux?|e-?gift|gift ?certificate|bon d'achat|\bsamples?\b|echantillons?|test product|shipping|insurance|frais de port|donation|mystery box|candles?|bougies?|incense|encens|\bmugs?\b|posters?|affiches?|\bbooks?\b|\blivres?\b|magazines?|\bzines?\b|vinyl|\blp\b|stickers?|autocollants?|skate ?decks?|\bdecks?\b|\bwheels?\b|\btrucks?\b|bearings|griptape|grip tape|\btowels?\b|serviettes?|blankets?|plaids?\b(?! shirt)|cushions?|coussins?|\bvases?\b|ceramics?|ceramiques?|\bplates?\b|assiettes?|\bcups?\b|\btasses?\b|bottles?|gourdes?|perfumes?|parfums?|fragrances?|eau de (parfum|toilette)|lighters?|briquets?|ashtrays?|cendriers?|playing cards|puzzles?|\btoys?\b|jouets?|figurines?|\btents?\b|\bchairs?\b|chaises?|\btables?\b|\blamps?\b|lampes?|stoves?|cookware|\bmats?\b|surfboards?|\bskis?\b(?! (jacket|pant|pants|bib))|snowboards?(?! (jacket|pant|pants))|bicycles?|\bbikes?\b|helmets?|casques?|hydration|nutrition|\bgels?\b|soaps?|savons?|shampoo|lotions?|cosmetics?|lip ?balm|nail|deodorant|toothbrush|repair kit|kit de reparation|laces?\b|lacets?\b|insoles?|semelles?|shoe care|cleaner|spray|wax\b|dog\b|chien|pet\b|leash|laisse|frisbee|ball\b|ballon|rugs?\b|tapis|carpets?|incense holder|tray\b|plateau|calendar|calendrier|notebook|carnet|pens?\b|stylos?|tote ?bag ?insert|storage|rangement|hanger|cintre|umbrella stand|art print|tirage|photograph|canvas print|digital|download|ebook|subscription|abonnement|membership|ticket|billet|workshop|atelier|repair service|retouche|alteration`);

/** @returns {{categorie:string, source:string|null, exclu:boolean}} */
export function categoriser({ nom = "", type = "", fil = [], tags = [] }) {
  const sources = [["nom", nom], ["type", type], ["fil", fil.slice(0, -1).join(" / ")], ["tags", tags.filter((t) => !/[|:_]\w|^\d|^[A-Z0-9_-]{6,}$/.test(t)).join(" ; ")]];
  let trouve = null;
  for (const [source, texte] of sources) {
    const t = plat(texte);
    if (!t) continue;
    const r = REGLES_CATEGORIE.find(([, re]) => re.test(t));
    if (r) { trouve = { categorie: r[0], source }; break; }
  }
  // Exclusion : objet non textile, sauf si le NOM désigne une catégorie de mode.
  const texteTout = plat([nom, type, fil.join(" ")].join(" "));
  const nomEstMode = trouve?.source === "nom";
  // Ce qui n'est pas un objet (carte cadeau, frais de port, échantillon, billet…) est écarté du catalogue.
  if (NON_PRODUIT.test(texteTout)) return { categorie: "autre", source: null, exclu: true };
  // Objets non textiles (maison, livres, parfums, skate…) : gardés en « lifestyle », hors des filtres vêtements par défaut.
  if (!nomEstMode && EXCLUSION.test(texteTout)) return { categorie: "lifestyle", source: "lifestyle", exclu: false };
  return { ...(trouve ?? { categorie: "autre", source: null }), exclu: false };
}

export const GROUPE_TAILLE = (c) =>
  ["chaussures", "sneakers", "bottes"].includes(c) ? "chaussures"
  : ["pantalon", "jean", "short", "jupe"].includes(c) ? "bas"
  : ["t-shirt", "chemise", "maille", "sweat", "veste", "manteau", "robe", "costume"].includes(c) ? "haut"
  : "accessoire";

// ─── Genre ───────────────────────────────────────────────────────────────────
export function genreDe(texte) {
  const t = plat(texte);
  const femme = /\b(women|womens|women's|woman|femmes?|ladies|lady|wmns|donna|damen?|womenswear|her)\b|レディース/.test(t);
  const homme = /\b(men|mens|men's|man|hommes?|uomo|herren|menswear|him)\b|メンズ/.test(t);
  const enfant = /\b(kids?|enfants?|junior|juniors|baby|bebe|toddler|youth|boys?|girls?|bambino|kinder)\b|キッズ/.test(t);
  const mixte = /\b(unisex|unisexe|mixte|gender ?neutral|genderless|all gender)\b|ユニセックス/.test(t);
  if (enfant && !homme && !femme) return "enfant";
  if (mixte || (homme && femme)) return "mixte";
  if (femme) return "femme";
  if (homme) return "homme";
  return null;
}

// ─── Couleurs ────────────────────────────────────────────────────────────────
export const FAMILLES = ["noir", "blanc", "écru / crème", "gris", "beige / sable", "marron", "camel", "kaki / olive", "vert", "bleu marine", "bleu", "bordeaux", "rouge", "rose", "orange", "jaune", "violet", "multicolore", "métal"];

// Expressions de plusieurs mots d'abord, puis mots seuls. Clés sans accents.
const MOTS_COULEUR = {
  "noir": "black noir nero schwarz sort zwart negro jet onyx ebony blk nior jet-black pitch caviar licorice tar raven obsidian ブラック kuro",
  "blanc": "white blanc bianco weiss hvid blanco optic snow pure-white bright-white wht ホワイト shiro",
  "écru / crème": "off-white offwhite ecru cream creme ivory ivoire natural naturel nature bone vanilla vanille milk lait chalk craie eggshell enoki undyed raw-white porcelain alabaster pearl perle coconut cotton-white parchment marshmallow ghost birch canvas antique-white winter-white whisper ivoire-casse off クリーム エクリュ",
  "gris": "grey gray gris grigio grau gra charcoal anthracite heather ash cendre slate ardoise smoke fumee granite graphite cement ciment concrete beton fog brume mist lead plomb dove mouse souris pebble galet storm iron-grey melange chine flint shadow asphalt pewter-grey zinc steel-grey gunsmoke grise グレー チャコール",
  "beige / sable": "beige sand sable stone pierre taupe mushroom champignon greige nude biscuit oat oatmeal avoine wheat ble desert dune putty mastic linen lin flax sesame sesamo almond amande latte fawn faon safari ecorce khaki-beige sandstone hemp chanvre bisque buff oyster huitre string ficelle tan-beige ベージュ cashew hummus kit putty mastic travertine",
  "marron": "brown marron brun chocolate chocolat coffee cafe mocha moka espresso chestnut chataigne walnut noyer umber bark earth terre tobacco tabac cocoa cacao truffle truffe bison sepia havana havane dark-brown brunette coffee-bean hazel noisette acorn gland peat tourbe pinecone cedar cedre otter loutre beaver castor teak teck rubber-brown dk-brown ブラウン chatain",
  "camel": "camel cognac caramel tan toffee whisky whiskey biscotti tawny fauve brandy saddle selle butterscotch honey-brown cuir ochre-brown amber-brown キャメル",
  "kaki / olive": "khaki kaki olive army military militaire drab olive-drab loden fatigue bronze-green ivy lichen field cargo-green moss-green tarmac sage-olive military-green army-green オリーブ カーキ",
  "vert": "green vert verde gruen grun gron forest foret emerald emeraude mint menthe sage sauge moss mousse bottle-green pine sapin pin jade lime citron-vert kelly teal sarcelle pistachio pistache apple pomme celadon seafoam evergreen eucalyptus fern fougere basil basilic leaf feuille clover trefle grass herbe spruce hunter racing-green petrol-green malachite matcha mantis グリーン midori",
  "bleu marine": "navy marine dark-navy midnight minuit ink encre indigo dark-blue bleu-fonce deep-blue night nuit oxford-blue admiral sailor dark-indigo raw-indigo rinse rinsed blue-black ネイビー peacoat-navy",
  "bleu": "blue bleu blu blau bla azul sky ciel azure azur cobalt royal cyan turquoise aqua denim light-blue powder poudre steel-blue petrol petrole ocean lake lac ice glace chambray baby-blue cornflower bleuet sapphire saphir electric marine-blue horizon cerulean lagoon lagon capri bleached stonewash washed-blue mid-blue medium-blue light-wash mid-wash stone-wash ブルー サックス ao",
  "bordeaux": "burgundy bordeaux wine vin maroon oxblood sang-de-boeuf merlot claret cordovan garnet grenat port bourgogne cabernet mulberry murier beet betterave bordo ボルドー エンジ",
  "rouge": "red rouge rosso rot rod rojo scarlet ecarlate crimson cramoisi cherry cerise tomato tomate fire feu ruby rubis carmine carmin vermilion vermillon poppy coquelicot lipstick racing-red signal-red cardinal brick-red レッド aka",
  "rose": "pink rose rosa blush fuchsia magenta salmon saumon dusty-rose bubblegum flamingo flamant candy raspberry framboise hot-pink old-rose vieux-rose petal petale ballet blossom sakura peony pivoine orchid-pink rosewood shell-pink ピンク",
  "orange": "orange arancio rust rouille terracotta terracota tangerine mandarine pumpkin citrouille potiron apricot abricot peach peche coral corail burnt-orange amber ambre safety-orange clay argile paprika brick brique sienna sienne cantaloupe melon papaya marigold persimmon kaki-orange copper-orange オレンジ",
  "jaune": "yellow jaune giallo gelb gul amarillo mustard moutarde lemon citron ochre ocre butter beurre canary canari sunflower tournesol saffron safran banana banane maize mais honey miel straw paille gold-yellow lemonade pollen sun soleil daffodil jonquille citrine ochra イエロー マスタード kiiro",
  "violet": "purple violet viola lila lilac lavender lavande plum prune aubergine eggplant mauve orchid orchidee grape raisin amethyst amethyste wisteria glycine iris periwinkle pervenche heliotrope thistle chardon violette パープル murasaki",
  "multicolore": "multi multicolor multicolour multicolore multicolored multi-color rainbow arc-en-ciel print printed imprime camo camouflage check checked carreaux plaid tartan stripe striped stripes raye rayure rayures floral fleuri leopard leopardo tie-dye tiedye patchwork mix mixed assorted paisley gingham vichy zebra animal graphic houndstooth pied-de-poule jacquard marble marbre splatter fair-isle argyle ikat batik マルチ",
  "métal": "silver argent argento gold dore golden gilt gunmetal brass laiton bronze cuivre copper chrome steel acier pewter etain metallic metallise platinum platine rose-gold sterling 925 18k 14k titanium titane palladium rhodium シルバー ゴールド",
};

const INDEX_COULEUR = new Map();
for (const [famille, mots] of Object.entries(MOTS_COULEUR)) for (const m of mots.split(/\s+/)) if (m && !INDEX_COULEUR.has(m)) INDEX_COULEUR.set(m, famille);

/** Nom marketing → famille, ou null si aucun mot connu. « Black / White » → noir (première couleur nommée). */
export function familleDe(nom) {
  if (!nom) return null;
  const t = plat(nom).replace(/[()[\]]/g, " ");
  const segments = t.split(/\s*(?:\/|\||,|&|\+| and | et | x )\s*/).filter(Boolean);
  const familles = [];
  for (const seg of segments) {
    const mots = seg.split(/[\s_]+/).filter(Boolean);
    let f = null;
    // expressions de 3, puis 2 mots (« sang de boeuf », « dark navy »), puis mots seuls, de la fin vers le début
    for (let n = Math.min(3, mots.length); n >= 1 && !f; n--) {
      for (let i = mots.length - n; i >= 0 && !f; i--) f = INDEX_COULEUR.get(mots.slice(i, i + n).join("-")) ?? null;
    }
    // Japonais / codes : « BLK », « NVY », « WHT »
    if (!f) { const c = seg.replace(/[^a-z]/g, ""); f = { blk: "noir", nvy: "bleu marine", wht: "blanc", gry: "gris", brn: "marron", grn: "vert", olv: "kaki / olive", bge: "beige / sable", ivr: "écru / crème", red: "rouge", blu: "bleu", pnk: "rose", ylw: "jaune", org: "orange", prp: "violet", crm: "écru / crème" }[c] ?? null; }
    if (f) familles.push(f);
  }
  const distinctes = [...new Set(familles)];
  if (distinctes.length >= 3) return "multicolore";
  return distinctes[0] ?? null;
}

/** HSL d'un pixel → famille (repli image, pour les noms qui ne disent rien : « Enoki », « Mongoose »). */
export function familleDepuisRGB(r, g, b) {
  const rr = r / 255, gg = g / 255, bb = b / 255;
  const max = Math.max(rr, gg, bb), min = Math.min(rr, gg, bb), l = (max + min) / 2, d = max - min;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (d) h = max === rr ? ((gg - bb) / d) % 6 : max === gg ? (bb - rr) / d + 2 : (rr - gg) / d + 4;
  h = (h * 60 + 360) % 360;
  if (l < 0.13) return "noir";
  if (s < 0.12) return l > 0.9 ? "blanc" : l > 0.78 ? "écru / crème" : "gris";
  if (l > 0.82 && h >= 25 && h < 70) return "écru / crème";
  if (h >= 15 && h < 50) {
    if (l < 0.3) return "marron";
    if (s < 0.35) return l > 0.6 ? "beige / sable" : "marron";
    if (l < 0.5) return s > 0.55 ? "camel" : "marron";
    return s > 0.6 ? "orange" : l > 0.62 ? "beige / sable" : "camel";
  }
  if (h >= 50 && h < 75 && s < 0.45 && l < 0.5) return "kaki / olive";
  if (h < 15 || h >= 345) return l < 0.32 ? "bordeaux" : l > 0.68 ? "rose" : "rouge";
  if (h < 50) return "orange";
  if (h < 70) return "jaune";
  if (h < 170) return s < 0.3 && l < 0.45 ? "kaki / olive" : "vert";
  if (h < 250) return l < 0.3 ? "bleu marine" : "bleu";
  if (h < 290) return l < 0.25 ? "bleu marine" : "violet";
  return l < 0.3 ? "bordeaux" : l > 0.6 ? "rose" : "violet";
}

// ─── Tailles ─────────────────────────────────────────────────────────────────
const LETTRES = { XXXS: "XXS", "3XS": "XXS", XXS: "XXS", "2XS": "XXS", XS: "XS", "X-SMALL": "XS", XSMALL: "XS", "EXTRA SMALL": "XS", S: "S", SMALL: "S", SM: "S", M: "M", MEDIUM: "M", MED: "M", MD: "M", L: "L", LARGE: "L", LG: "L", XL: "XL", "X-LARGE": "XL", XLARGE: "XL", "EXTRA LARGE": "XL", XXL: "XXL", "2XL": "XXL", "XX-LARGE": "XXL", XXLARGE: "XXL", XXXL: "XXXL", "3XL": "XXXL", "4XL": "XXXL", "5XL": "XXXL", XXXXL: "XXXL" };
const TU = /^(O\/?S|OS|ONE ?SIZE|ONESIZE|TU|T\.U\.?|TAILLE UNIQUE|UNIQUE|FREE( SIZE)?|F|U|UNI|NS|N\/A|DEFAULT TITLE|ONE SIZE FITS (ALL|MOST)|OSFA|OSFM|ALL|FITS ALL|FREE ?SIZE|STANDARD|REGULAR|フリー)$/;
// Hauts, tailles italiennes / européennes homme et françaises femme
const HAUT_IT = { 42: "XXS", 44: "XS", 46: "S", 48: "M", 50: "L", 52: "XL", 54: "XXL", 56: "XXXL", 58: "XXXL" };
const HAUT_FR_F = { 30: "XXS", 32: "XXS", 34: "XS", 36: "S", 38: "M", 40: "L", 42: "XL", 44: "XXL", 46: "XXXL", 48: "XXXL" };
const HAUT_JP = { 0: "XS", 1: "S", 2: "M", 3: "L", 4: "XL", 5: "XXL", 6: "XXXL" };
const HAUT_JP2 = { 0: "XS", 1: "S", 2: "M", 3: "L", 4: "XL", 5: "XXL" }; // « 01 », « 02 »… (WTAPS, Neighborhood)
// Chaussures : tables de conversion approximatives vers EU (documentées dans docs/catalogue.md)
const US_H = { 4: 36, 4.5: 36.5, 5: 37.5, 5.5: 38, 6: 38.5, 6.5: 39, 7: 40, 7.5: 40.5, 8: 41, 8.5: 42, 9: 42.5, 9.5: 43, 10: 44, 10.5: 44.5, 11: 45, 11.5: 45.5, 12: 46, 12.5: 47, 13: 47.5, 14: 48.5, 15: 49.5 };
const US_F = { 4: 34.5, 4.5: 35, 5: 35.5, 5.5: 36, 6: 36.5, 6.5: 37, 7: 37.5, 7.5: 38, 8: 38.5, 8.5: 39, 9: 40, 9.5: 40.5, 10: 41, 10.5: 42, 11: 42.5, 12: 44 };
const UK = { 2: 35, 2.5: 35.5, 3: 36, 3.5: 36.5, 4: 37, 4.5: 37.5, 5: 38, 5.5: 38.5, 6: 39, 6.5: 40, 7: 40.5, 7.5: 41, 8: 42, 8.5: 42.5, 9: 43, 9.5: 44, 10: 44.5, 10.5: 45, 11: 46, 11.5: 46.5, 12: 47, 13: 48 };
const CM = (cm) => Math.round((cm * 1.5 + 2) * 2) / 2; // longueur de pied (cm) → pointure EU, approx.

const demi = (n) => Math.round(n * 2) / 2;
const nombre = (s) => {
  const t = s.replace(",", ".").replace(/\s*(1\/2|½)/, ".5").replace(/⅓/, ".33").replace(/⅔/, ".66");
  const m = t.match(/\d+(\.\d+)?/);
  return m ? Number(m[0]) : null;
};

/**
 * @param label  taille d'origine
 * @param ctx    { groupe: "haut"|"bas"|"chaussures"|"accessoire", genre, devise, valeurs: string[] (toutes les tailles du produit) }
 * @returns normalisée (« M », « W32 », « EU 50 », « EU 42.5 », « TU ») ou null si inconnue
 */
export function normaliserTaille(label, ctx) {
  if (label == null) return null;
  let t = String(label).toUpperCase().replace(/^(SIZE|TAILLE|SZ|TALLA|TAGLIA)\s*[:\-]?\s*/, "").replace(/\s+/g, " ").trim();
  if (!t) return null;
  if (TU.test(t)) return "TU";
  const lettre = t.replace(/\s*\(.*\)$/, "").split(/\s*[\/|]\s*|\s+-\s+/)[0].trim();
  if (LETTRES[lettre]) return LETTRES[lettre];

  // Enfant : « 6-7 ans (122cm) », « 2-3 Years », « 12 ans », « 6-12 mois »
  let k;
  if ((k = t.match(/^(\d{1,2})\s*-\s*(\d{1,2})\s*(ANS|YEARS?|YRS?|Y)\b/))) return `${Number(k[1])}-${Number(k[2])} ans`;
  if ((k = t.match(/^(\d{1,2})\s*(ANS|YEARS?|YRS?|Y)\b/))) return `${Number(k[1])} ans`;
  if ((k = t.match(/^(\d{1,2})\s*-\s*(\d{1,2})\s*(MOIS|MONTHS?|M)\b/))) return `${Number(k[1])}-${Number(k[2])} mois`;
  // Plusieurs systèmes dans le même label (« UK8 / EU42 / US9 ») : la pointure EU fait foi, quel que soit le groupe.
  if ((k = t.match(/\bEU\s*(\d{2}(?:[.,]5)?)\b/)) && /[\/|]/.test(t)) return `EU ${demi(nombre(k[1]))}`;
  // Fourchettes de chaussettes et collants : « 37-39 », « 43-46 »
  if ((k = t.match(/^(\d{2})\s*-\s*(\d{2})$/)) && Number(k[1]) >= 33 && Number(k[2]) <= 50 && Number(k[1]) < Number(k[2])) return `EU ${k[1]}-${k[2]}`;

  // Grilles femme UK / US (6, 8, 10, 12…) sur les vêtements : UK n = FR n + 28, US n = FR n + 32.
  if ((ctx.groupe === "haut" || ctx.groupe === "bas") && ctx.genre !== "homme") {
    const m = t.match(/^(UK|US)?\s*(\d{1,2})$/);
    if (m) {
      const n = Number(m[2]);
      const nums = (ctx.valeurs ?? []).map((v) => String(v).trim().toUpperCase().replace(/^(UK|US)\s*/, "")).filter((v) => /^\d{1,2}$/.test(v)).map(Number);
      // Grille femme anglo-saxonne : préfixe explicite, ou au moins deux tailles paires entre 6 et 20 dont une ≥ 10.
      const grille = m[1] || (nums.filter((x) => x % 2 === 0 && x >= 6 && x <= 20).length >= 2 && nums.some((x) => x >= 10 && x <= 20) && !nums.some((x) => x > 24));
      if (grille && n % 2 === 0 && n <= 24) {
        // Sans préfixe : grille US pour les boutiques en dollars, grille UK ailleurs (Europe, Royaume-Uni).
        const uk = m[1] === "UK" || (!m[1] && !["USD", "CAD", "AUD"].includes(ctx.devise));
        return HAUT_FR_F[n + (uk ? 28 : 32)] ?? (n + (uk ? 28 : 32) < 30 ? "XXS" : "XXXL");
      }
    }
  }

  if (ctx.groupe === "chaussures") {
    let m;
    if ((m = t.match(/\bEU(?:R)?\s*(\d+(?:[.,]\d+)?(?:\s*(?:1\/2|½|⅓|⅔))?)|(\d+(?:[.,]\d+)?(?:\s*(?:1\/2|½|⅓|⅔))?)\s*EU\b/))) return `EU ${demi(nombre(m[1] ?? m[2]))}`;
    if ((m = t.match(/\bUK\s*(\d+(?:[.,]5)?)|(\d+(?:[.,]5)?)\s*UK\b/))) { const n = nombre(m[1] ?? m[2]); return UK[n] ? `EU ${UK[n]}` : null; }
    if ((m = t.match(/\b(?:US\s*)?([MW])\s*(\d+(?:[.,]5)?)|\bUS\s*(\d+(?:[.,]5)?)|(\d+(?:[.,]5)?)\s*US\b/))) {
      const femme = m[1] === "W" || (m[1] == null && ctx.genre === "femme");
      const n = nombre(m[2] ?? m[3] ?? m[4]);
      const eu = (femme ? US_F : US_H)[n];
      return eu ? `EU ${eu}` : null;
    }
    if ((m = t.match(/(\d{2}(?:[.,]\d)?)\s*CM\b/))) return `EU ${CM(nombre(m[1]))}`;
    const n = nombre(t);
    if (n == null) return null;
    if (n >= 34 && n <= 50) return `EU ${demi(n)}`;
    if (n >= 21 && n <= 31) return `EU ${CM(n)}`; // pointure japonaise en cm
    if (n >= 3 && n <= 15) {
      const table = ctx.devise === "GBP" ? UK : ctx.genre === "femme" ? US_F : US_H;
      return table[n] ? `EU ${table[n]}` : null;
    }
    return null;
  }

  if (ctx.groupe === "bas") {
    let m;
    if ((m = t.match(/^W?\s*(\d{2})\s*(?:[X\/]\s*L?\s*\d{2})?$/)) || (m = t.match(/^W(\d{2})/))) {
      const n = Number(m[1]);
      const nums = (ctx.valeurs ?? []).map((v) => nombre(String(v))).filter((x) => x != null);
      const estW = /^W/.test(t) || /X|\//.test(t) || n < 34 || (n <= 40 && !nums.some((x) => x > 40) && (nums.some((x) => x < 34) || ctx.devise === "USD"));
      if (estW && n >= 24 && n <= 44) return `W${n}`;
      if (n >= 32 && n <= 60) return `EU ${n}`;
    }
    const n = nombre(t);
    if (n != null && n <= 6 && /^0?\d$/.test(t)) return HAUT_JP[n] ?? null; // pantalons japonais 0–5 → lettres
    return null;
  }

  if (ctx.groupe === "haut") {
    if (/^0\d$/.test(t)) return HAUT_JP2[Number(t)] ?? null;
    if (/^\d$/.test(t)) return HAUT_JP[Number(t)] ?? null;
    const n = /^(IT|EU|FR)?\s*\d{2}$/.test(t) ? nombre(t) : null;
    if (n != null) {
      // 32–42 n'existe pas en taille homme italienne : c'est forcément une grille femme française.
      const nums = (ctx.valeurs ?? []).map((v) => nombre(String(v))).filter((x) => x != null);
      const femme = ctx.genre === "femme" || nums.some((x) => x < 42);
      return (femme ? HAUT_FR_F[n] : HAUT_IT[n]) ?? null;
    }
    return null;
  }
  // Accessoires (chaussettes, ceintures…) : pointure EU si le nombre s'y prête
  const n = /^\d{2}([.,]5)?$/.test(t) ? nombre(t) : null;
  if (n != null && n >= 34 && n <= 48) return `EU ${demi(n)}`;
  return null;
}

// ─── Matières (noms canoniques en français) ─────────────────────────────────
export const MATIERES = [
  ["coton", /\b(coton|cotton|cotone|baumwolle|organic cotton|supima|pima)\b/],
  ["laine", /\b(laine|wool|lana|wolle|lambswool|virgin wool|shetland)\b/],
  ["mérinos", /\b(merinos?)\b/],
  ["cachemire", /\b(cachemire|cashmere|kaschmir)\b/],
  ["mohair", /\bmohair\b/],
  ["alpaga", /\b(alpaga|alpaca)\b/],
  ["lin", /\b(lin|linen|lino|leinen)\b/],
  ["soie", /\b(soie|silk|seta|seide)\b/],
  ["chanvre", /\b(chanvre|hemp)\b/],
  ["nylon", /\b(nylon|polyamide|polyamid|cordura)\b/],
  ["polyester", /\b(polyester|recycled polyester|polyestere)\b/],
  ["viscose", /\b(viscose|rayon|viscosa)\b/],
  ["lyocell", /\b(lyocell|tencel)\b/],
  ["modal", /\bmodal\b/],
  ["cupro", /\bcupro\b/],
  ["acrylique", /\b(acrylique|acrylic|acrilico)\b/],
  ["élasthanne", /\b(elasthanne|elastane|spandex|lycra|elasthan)\b/],
  ["cuir", /\b(cuir|leather|pelle|leder|calfskin|lambskin|cowhide|veau|agneau)\b/],
  ["daim", /\b(daim|suede|nubuck|velours de cuir)\b/],
  ["peau lainée", /\b(shearling|peau lainee|mouton retourne)\b/],
  ["denim", /\b(denim|selvedge|selvage)\b/],
  ["velours côtelé", /\b(velours cotele|corduroy|cord)\b/],
  ["velours", /\b(velours|velvet|velluto)\b/],
  ["flanelle", /\b(flanelle|flannel)\b/],
  ["tweed", /\btweed\b/],
  ["Gore-Tex", /\bgore-?tex\b/],
  ["caoutchouc", /\b(caoutchouc|rubber|gomma|vibram)\b/],
  ["polyuréthane", /\b(polyurethane|polyurethan|\bpu\b)\b/],
  ["argent", /\b(argent|sterling silver|silver 925|925 silver|argento)\b/],
  ["or", /\b(or jaune|or rose|solid gold|gold plated|plaque or|vermeil|18k|14k|9k gold)\b/],
  ["laiton", /\b(laiton|brass|ottone)\b/],
  ["acier", /\b(acier|stainless steel|steel)\b/],
  ["duvet", /\b(duvet|down fill|goose down|duck down|plumes?)\b/],
];

export function matieresDe(texte) {
  const t = plat(texte);
  return MATIERES.filter(([, re]) => re.test(t)).map(([m]) => m);
}

/** HTML → texte propre, coupé à `max` caractères sur un mot. */
export function texteDe(html, max = 600) {
  const t = String(html ?? "")
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>|<\/(p|li|div|h\d)>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#0?39;|&rsquo;|&#8217;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&eacute;/g, "é").replace(/&egrave;/g, "è").replace(/&agrave;/g, "à").replace(/&[a-z]+;/g, " ")
    .replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const coupe = t.slice(0, max - 1);
  return coupe.slice(0, coupe.lastIndexOf(" ") > max * 0.7 ? coupe.lastIndexOf(" ") : coupe.length).replace(/[,;:\s]+$/, "") + "…";
}

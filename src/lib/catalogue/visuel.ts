// Recherche visuelle, côté navigateur : la photo est analysée SUR L'APPAREIL par MobileCLIP S0 (transformers.js),
// réduite à 192 nombres avec la projection figée du catalogue, puis seuls ces nombres partent vers /api/articles/visuel.
// Le modèle (11,8 Mo) est servi par le site lui-même (public/catalogue/modele) ; il n'est chargé qu'au premier usage.
// Calcul identique à scripts/catalogue/vecteurs.mjs (mêmes fichiers de modèle, même projection).
import { DIMENSIONS_VISUEL, type ReponseVisuel } from "./types";

/**
 * Interrupteur de la recherche par photo (catalogue et REW). Reste à false tant que les vecteurs du catalogue ne sont pas
 * dans Vectorize et que public/catalogue/projection-clip.bin n'existe pas (voir docs/catalogue.md).
 */
export const RECHERCHE_PHOTO_ACTIVE = false;

const MODELE = "Xenova/mobileclip_s0";
const D = 512;

type Encodeur = (image: Blob) => Promise<Float32Array>;
let encodeur: Promise<Encodeur> | null = null;
let projection: Promise<{
  moyenne: Float32Array;
  matrice: Float32Array;
}> | null = null;

function chargerProjection() {
  projection ??= fetch("/catalogue/projection-clip.bin")
    .then((r) =>
      r.ok ? r.arrayBuffer() : Promise.reject(new Error("projection")),
    )
    .then((b) => {
      const f = new Float32Array(b);
      return { moyenne: f.subarray(0, D), matrice: f.subarray(D) };
    });
  return projection;
}

function chargerEncodeur(): Promise<Encodeur> {
  encodeur ??= (async () => {
    const { AutoProcessor, CLIPVisionModelWithProjection, RawImage, env } =
      await import("@huggingface/transformers");
    env.allowRemoteModels = false;
    env.allowLocalModels = true;
    env.localModelPath = "/catalogue/modele/";
    const [proc, modele] = await Promise.all([
      AutoProcessor.from_pretrained(MODELE),
      CLIPVisionModelWithProjection.from_pretrained(MODELE, {
        dtype: "q8",
        device: "wasm",
      }),
    ]);
    return async (image: Blob) => {
      const img = await RawImage.fromBlob(image);
      const { image_embeds } = await modele(await proc(img));
      return Float32Array.from(image_embeds.data as Float32Array);
    };
  })();
  // Échec (réseau, navigateur trop ancien) : on pourra réessayer
  encodeur.catch(() => (encodeur = null));
  return encodeur;
}

/** Prépare le modèle en avance (au survol du bouton « Photo ») */
export function prechargerVisuel() {
  if (!RECHERCHE_PHOTO_ACTIVE) return;
  void chargerEncodeur().catch(() => {});
  void chargerProjection().catch(() => {});
}

function normaliser(v: Float32Array) {
  let n = 0;
  for (const x of v) n += x * x;
  n = Math.sqrt(n) || 1;
  for (let i = 0; i < v.length; i++) v[i] /= n;
  return v;
}

/** Photo → vecteur de 192 nombres (normalisé, projeté) */
export async function vecteurPhoto(photo: Blob): Promise<number[]> {
  if (!RECHERCHE_PHOTO_ACTIVE) throw new Error("recherche photo inactive");
  const [encoder, { moyenne, matrice }] = await Promise.all([
    chargerEncodeur(),
    chargerProjection(),
  ]);
  const v = normaliser(await encoder(photo));
  const p = new Float32Array(DIMENSIONS_VISUEL);
  for (let k = 0; k < DIMENSIONS_VISUEL; k++) {
    let s = 0;
    const base = k * D;
    for (let i = 0; i < D; i++) s += (v[i] - moyenne[i]) * matrice[base + i];
    p[k] = s;
  }
  return Array.from(normaliser(p), (x) => Math.round(x * 1e5) / 1e5);
}

/** Pièces proches d'un vecteur, avec les mêmes filtres que la liste (catégorie, genre, prixMax…) */
export async function chercherParVecteur(
  vecteur: number[],
  filtres: Record<string, string>,
  signal?: AbortSignal,
): Promise<ReponseVisuel> {
  const r = await fetch("/api/articles/visuel", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...filtres, vecteur }),
    signal,
  });
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
}

/** Aperçu léger de la photo pour l'interface (reste dans la page, jamais envoyé) */
export function apercuPhoto(photo: Blob): Promise<string> {
  return new Promise((ok, ko) => {
    const url = URL.createObjectURL(photo);
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      const e = Math.min(1, 240 / Math.max(img.width, img.height));
      c.width = Math.round(img.width * e);
      c.height = Math.round(img.height * e);
      c.getContext("2d")?.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      ok(c.toDataURL("image/jpeg", 0.8));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      ko(new Error("image"));
    };
    img.src = url;
  });
}

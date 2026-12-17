import { rgbToHex, rgbToHsl, type Rgb } from "../lib/color";

export interface PaletteColor {
  hex: string;
  /** Part de l'image couverte par cette couleur (0–1). */
  share: number;
  /** Couleur assez saturée et ni trop claire ni trop sombre pour servir d'accent. */
  vivid: boolean;
}

interface Bucket {
  count: number;
  r: number;
  g: number;
  b: number;
}

const SAMPLE_SIZE = 64;

function distance(a: Rgb, b: Rgb): number {
  return Math.hypot(a.r - b.r, a.g - b.g, a.b - b.b);
}

/**
 * Classe les couleurs d'une image à partir de ses pixels RGBA.
 * Fonction pure (testable sans canvas).
 * Les couleurs vives sont classées avant les neutres ; à l'intérieur de chaque groupe,
 * les couleurs les plus présentes (pondérées par la saturation) passent en premier.
 */
export function rankColors(pixels: Uint8ClampedArray, limit = 6): PaletteColor[] {
  const buckets = new Map<number, Bucket>();
  let total = 0;
  for (let index = 0; index < pixels.length; index += 4) {
    if (pixels[index + 3] < 200) continue;
    const r = pixels[index];
    const g = pixels[index + 1];
    const b = pixels[index + 2];
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const bucket = buckets.get(key) ?? { count: 0, r: 0, g: 0, b: 0 };
    bucket.count += 1;
    bucket.r += r;
    bucket.g += g;
    bucket.b += b;
    buckets.set(key, bucket);
    total += 1;
  }
  if (total === 0) return [];

  const scored = [...buckets.values()]
    .map((bucket) => {
      const rgb = { r: bucket.r / bucket.count, g: bucket.g / bucket.count, b: bucket.b / bucket.count };
      const { s, l } = rgbToHsl(rgb);
      const vivid = s >= 0.28 && l >= 0.14 && l <= 0.86;
      // Les tons moyens et saturés sont favorisés ; les quasi-blancs et quasi-noirs pénalisés.
      const lightnessWeight = 1 - Math.min(1, Math.abs(l - 0.5) * 1.5);
      const score = bucket.count * (vivid ? 1 + s * 2 * lightnessWeight : 0.35);
      return { rgb, vivid, score, count: bucket.count };
    })
    .sort((a, b) => Number(b.vivid) - Number(a.vivid) || b.score - a.score);

  // Fusionne les teintes très proches pour ne garder que des couleurs distinctes.
  const merged: { rgb: Rgb; vivid: boolean; count: number }[] = [];
  for (const candidate of scored) {
    const similar = merged.find((item) => distance(item.rgb, candidate.rgb) < 48);
    if (similar) similar.count += candidate.count;
    else merged.push({ rgb: candidate.rgb, vivid: candidate.vivid, count: candidate.count });
    if (merged.length >= limit * 3) break;
  }

  return merged
    .filter((item) => item.count / total >= 0.004)
    .slice(0, limit)
    .map((item) => ({ hex: rgbToHex(item.rgb), share: item.count / total, vivid: item.vivid }));
}

function samplePixels(image: CanvasImageSource & { width: number; height: number }): Uint8ClampedArray | null {
  const ratio = Math.min(1, SAMPLE_SIZE / Math.max(image.width, image.height));
  const width = Math.max(1, Math.round(image.width * ratio));
  const height = Math.max(1, Math.round(image.height * ratio));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return null;
  context.drawImage(image, 0, 0, width, height);
  try {
    return context.getImageData(0, 0, width, height).data;
  } catch {
    return null;
  }
}

export interface ImageTheme {
  palette: PaletteColor[];
  /** Couleur qui marque l'événement (la couleur vive dominante), ou null. */
  accent: string | null;
}

/** Analyse d'un visuel : palette et couleur d'accent proposée. */
export function analyzeImage(image: CanvasImageSource & { width: number; height: number }, limit = 6): ImageTheme {
  const pixels = samplePixels(image);
  if (!pixels) return { palette: [], accent: null };
  const palette = rankColors(pixels, limit);
  return { palette, accent: suggestedPrimary(palette) };
}

/** Extrait la palette d'une image (fond de template) dans le navigateur. */
export function extractPalette(image: CanvasImageSource & { width: number; height: number }, limit = 6): PaletteColor[] {
  const ratio = Math.min(1, SAMPLE_SIZE / Math.max(image.width, image.height));
  const width = Math.max(1, Math.round(image.width * ratio));
  const height = Math.max(1, Math.round(image.height * ratio));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return [];
  context.drawImage(image, 0, 0, width, height);
  try {
    return rankColors(context.getImageData(0, 0, width, height).data, limit);
  } catch {
    return [];
  }
}

/** Couleur d'accent proposée automatiquement : la première couleur vive, sinon aucune. */
export function suggestedPrimary(palette: PaletteColor[]): string | null {
  return palette.find((color) => color.vivid)?.hex ?? null;
}

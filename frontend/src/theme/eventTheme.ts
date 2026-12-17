import {
  ensureContrast,
  hexToRgb,
  hslToRgb,
  mix,
  readableOn,
  rgbChannels,
  rgbToHex,
  rgbToHsl,
  type Rgb,
} from "../lib/color";

/** Variables CSS (canaux RGB) d'un thème d'événement, pour le mode clair et le mode sombre. */
export interface ThemeVariables {
  light: Record<string, string>;
  dark: Record<string, string>;
}

const LIGHT_CANVAS: Rgb = { r: 247, g: 246, b: 243 };
const LIGHT_SURFACE: Rgb = { r: 255, g: 255, b: 255 };
const DARK_CANVAS: Rgb = { r: 18, g: 17, b: 16 };
const DARK_SURFACE: Rgb = { r: 27, g: 26, b: 24 };

function shiftLightness(color: Rgb, delta: number): Rgb {
  const hsl = rgbToHsl(color);
  return hslToRgb({ ...hsl, l: Math.min(1, Math.max(0, hsl.l + delta)) });
}

/** Calcule toutes les variantes lisibles à partir d'une seule couleur d'accent. */
export function buildThemeVariables(primaryHex: string): ThemeVariables {
  const base = hexToRgb(primaryHex);
  const isLight = rgbToHsl(base).l > 0.6;

  // Mode clair : la couleur telle quelle pour les fonds de boutons.
  const lightPrimary = base;
  const lightHover = shiftLightness(base, isLight ? -0.08 : -0.07);
  const lightInk = ensureContrast(base, LIGHT_SURFACE, 4.5);

  // Mode sombre : on éclaircit si la couleur se perd sur le fond.
  const darkPrimary = ensureContrast(base, DARK_SURFACE, 3);
  const darkInk = ensureContrast(base, DARK_SURFACE, 4.5);

  return {
    light: {
      "--primary": rgbChannels(lightPrimary),
      "--primary-hover": rgbChannels(lightHover),
      "--primary-fg": rgbChannels(readableOn(lightPrimary)),
      "--primary-soft": rgbChannels(mix(LIGHT_SURFACE, base, 0.12)),
      "--primary-ink": rgbChannels(lightInk),
      "--canvas": rgbChannels(mix(LIGHT_CANVAS, base, 0.045)),
      "--surface-2": rgbChannels(mix({ r: 241, g: 239, b: 235 }, base, 0.06)),
    },
    dark: {
      "--primary": rgbChannels(darkPrimary),
      "--primary-hover": rgbChannels(shiftLightness(darkPrimary, 0.06)),
      "--primary-fg": rgbChannels(readableOn(darkPrimary)),
      "--primary-soft": rgbChannels(mix(DARK_SURFACE, base, 0.2)),
      "--primary-ink": rgbChannels(darkInk),
      "--canvas": rgbChannels(mix(DARK_CANVAS, base, 0.05)),
      "--surface-2": rgbChannels(mix({ r: 37, g: 35, b: 33 }, base, 0.08)),
    },
  };
}

const STYLE_ID = "billetterie-event-theme";

function block(selector: string, variables: Record<string, string>): string {
  return `${selector}{${Object.entries(variables).map(([name, value]) => `${name}:${value}`).join(";")}}`;
}

/**
 * Applique (ou retire, avec null) la couleur de l'événement sur toute l'application.
 * Le mode clair/sombre est un choix de l'utilisateur (stores/appearance.ts) : les variantes
 * claires et sombres de la couleur sont toutes deux injectées.
 */
export function applyEventColor(color: string | null): void {
  const existing = document.getElementById(STYLE_ID);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (!color) {
    existing?.remove();
    meta?.setAttribute("content", "#1A1917");
    return;
  }
  const variables = buildThemeVariables(color);
  const stage = { ...variables.dark };
  delete stage["--canvas"];
  delete stage["--surface-2"];
  const css = [
    block(":root", variables.light),
    `@media (prefers-color-scheme: dark){${block(":root:not(.theme-light)", variables.dark)}}`,
    block("html.theme-dark", variables.dark),
    // L'écran de scan est toujours sombre : il reçoit les variantes sombres de l'accent, sans teinte de fond.
    block("body.theme-dark", stage),
  ].join("");
  const style = existing ?? Object.assign(document.createElement("style"), { id: STYLE_ID });
  style.textContent = css;
  if (!existing) document.head.appendChild(style);
  meta?.setAttribute("content", rgbToHex(hexToRgb(color)));
}

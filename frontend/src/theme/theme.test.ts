import { describe, expect, it } from "vitest";
import { contrastRatio, ensureContrast, hexToRgb, rgbToHex } from "../lib/color";
import { layoutSchema } from "../ticket-render/layout.schema";
import { buildThemeVariables } from "./eventTheme";
import { rankColors, suggestedPrimary } from "./palette";

function pixels(colors: [number, number, number, number][]): Uint8ClampedArray {
  const data = new Uint8ClampedArray(colors.reduce((total, [, , , count]) => total + count * 4, 0));
  let offset = 0;
  for (const [r, g, b, count] of colors) {
    for (let index = 0; index < count; index += 1) {
      data.set([r, g, b, 255], offset);
      offset += 4;
    }
  }
  return data;
}

function channels(value: string): string {
  return rgbToHex(Object.fromEntries(["r", "g", "b"].map((key, index) => [key, Number(value.split(" ")[index])])) as never);
}

describe("couleurs", () => {
  it("calcule le contraste WCAG", () => {
    expect(contrastRatio("#000000", "#FFFFFF")).toBeCloseTo(21, 0);
    expect(contrastRatio("#FFFFFF", "#FFFFFF")).toBeCloseTo(1, 5);
  });

  it("assombrit une couleur trop claire jusqu'au contraste demandé", () => {
    const yellow = hexToRgb("#F5D90A");
    const ink = ensureContrast(yellow, hexToRgb("#FFFFFF"), 4.5);
    expect(contrastRatio(ink, hexToRgb("#FFFFFF"))).toBeGreaterThanOrEqual(4.5);
  });
});

describe("palette d'un visuel", () => {
  it("privilégie la couleur vive dominante plutôt que le blanc majoritaire", () => {
    const palette = rankColors(pixels([
      [255, 255, 255, 600],
      [11, 110, 79, 300],
      [232, 178, 58, 60],
    ]));
    expect(palette[0].vivid).toBe(true);
    expect(suggestedPrimary(palette)).toBe("#0B6E4F");
    expect(palette.some((color) => color.hex === "#FFFFFF" && !color.vivid)).toBe(true);
  });

  it("ne propose aucun accent pour un visuel noir et blanc", () => {
    const palette = rankColors(pixels([
      [255, 255, 255, 500],
      [20, 20, 20, 500],
    ]));
    expect(suggestedPrimary(palette)).toBeNull();
  });
});

describe("thème d'événement", () => {
  it("garde un texte lisible sur les boutons et les liens", () => {
    for (const color of ["#0B6E4F", "#F5D90A", "#E2541B", "#1A1917", "#7C3AED"]) {
      const { light, dark } = buildThemeVariables(color);
      expect(contrastRatio(channels(light["--primary-fg"]), channels(light["--primary"]))).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(channels(light["--primary-ink"]), "#FFFFFF")).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(channels(dark["--primary-ink"]), "#1B1A18")).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe("couleur d'un billet blanc et bleu", () => {
  it("retient le bleu comme couleur de l'événement, pas le blanc", () => {
    const whiteAndBlue = pixels([
      [255, 255, 255, 700],
      [29, 78, 216, 300],
    ]);
    expect(suggestedPrimary(rankColors(whiteAndBlue))).toBe("#1D4ED8");
  });
});

describe("format du layout", () => {
  it("accepte le téléphone et l'ancienne clé theme.mode (templates déjà enregistrés)", () => {
    const layout = {
      schemaVersion: 1,
      fields: [
        { key: "phone", x: 0, y: 0, width: 300, height: 40, fontFamily: "Inter", fontWeight: 400, fontSize: 24, minFontSize: 12, color: "#111111", align: "left", uppercase: false },
        { key: "qr", x: 0, y: 100, size: 200, margin: 8, darkColor: "#000000", lightColor: "#FFFFFF" },
      ],
      theme: { mode: "light" },
    };
    expect(layoutSchema.safeParse(layout).success).toBe(true);
    expect(layoutSchema.safeParse({ ...layout, theme: { mode: "auto" } }).success).toBe(false);
  });
});

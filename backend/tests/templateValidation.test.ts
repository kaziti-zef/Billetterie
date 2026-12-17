import { describe, expect, it } from "vitest";
import { AppError } from "../src/lib/errors";
import { layoutSchema } from "../src/modules/templates/layout.schema";
import {
  validateBackground,
  validateLayoutBounds,
} from "../src/modules/templates/templateValidation";

function pngHeader(width: number, height: number): Buffer {
  const buffer = Buffer.alloc(24);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(buffer);
  buffer.writeUInt32BE(13, 8);
  buffer.write("IHDR", 12, "ascii");
  buffer.writeUInt32BE(width, 16);
  buffer.writeUInt32BE(height, 20);
  return buffer;
}

const qrField = {
  key: "qr" as const,
  x: 0,
  y: 0,
  size: 200,
  margin: 0,
  darkColor: "#000000",
  lightColor: "#FFFFFF",
};

describe("template validation", () => {
  it("accepts PNG magic bytes and reads the image dimensions", () => {
    expect(validateBackground({ buffer: pngHeader(600, 800) })).toMatchObject({
      mime: "image/png",
      width: 600,
      height: 800,
    });
  });

  it("rejects a non-image file and images outside the dimension limits", () => {
    expect(() =>
      validateBackground({ buffer: Buffer.from("not an image") }),
    ).toThrow(AppError);
    expect(validateBackground({ buffer: pngHeader(1200, 420) })).toMatchObject({ width: 1200, height: 420 });
    expect(() => validateBackground({ buffer: pngHeader(500, 500) })).toThrow();
    expect(() => validateBackground({ buffer: pngHeader(250, 800) })).toThrow(
      AppError,
    );
  });

  it("checks QR readability and that all fields fit the background", () => {
    const layout = layoutSchema.parse({ schemaVersion: 1, fields: [qrField] });
    expect(() => validateLayoutBounds(layout, 600, 600)).not.toThrow();
    expect(() => validateLayoutBounds(layout, 1200, 1200)).toThrow(AppError);

    const outsideLayout = layoutSchema.parse({
      schemaVersion: 1,
      fields: [{ ...qrField, x: 500 }],
    });
    expect(() => validateLayoutBounds(outsideLayout, 600, 600)).toThrow(
      AppError,
    );
  });

  it("rejects image uploads above five mebibytes", () => {
    const oversized = Buffer.alloc(5 * 1024 * 1024 + 1);
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(
      oversized,
    );
    expect(() => validateBackground({ buffer: oversized })).toThrow(AppError);
  });
});

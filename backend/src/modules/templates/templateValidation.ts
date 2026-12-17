import { imageSize } from "image-size";
import { AppError } from "../../lib/errors";
import { layoutSchema, type TicketLayout } from "./layout.schema";

export const MAX_BACKGROUND_BYTES = 5 * 1024 * 1024;
export const MIN_SHORT_SIDE = 300;
export const MIN_LONG_SIDE = 600;
export const MAX_SIDE = 4000;
const PNG_SIGNATURE = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);

export interface BackgroundUpload {
  buffer: Buffer;
}

export interface ValidatedBackground {
  data: Buffer;
  mime: "image/png" | "image/jpeg";
  width: number;
  height: number;
}

export function validateBackground(
  file: BackgroundUpload,
): ValidatedBackground {
  if (file.buffer.byteLength > MAX_BACKGROUND_BYTES) {
    throw new AppError(
      413,
      "FILE_TOO_LARGE",
      "L'image de fond dépasse la taille maximale de 5 Mo.",
    );
  }

  const isPng = file.buffer
    .subarray(0, PNG_SIGNATURE.length)
    .equals(PNG_SIGNATURE);
  const isJpeg =
    file.buffer[0] === 0xff &&
    file.buffer[1] === 0xd8 &&
    file.buffer[2] === 0xff;
  if (!isPng && !isJpeg) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      "Le fichier doit être une image PNG ou JPEG.",
    );
  }

  let dimensions: ReturnType<typeof imageSize>;
  try {
    dimensions = imageSize(file.buffer);
  } catch {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      "L'image de fond ne peut pas être lue.",
    );
  }

  // Petit côté ≥ 300 px (un QR de 200 px doit tenir), grand côté ≥ 600 px, aucun côté > 4000 px.
  // Accepte les billets en bandeau (ex. 1200 × 420).
  const shortSide = Math.min(dimensions.width, dimensions.height);
  const longSide = Math.max(dimensions.width, dimensions.height);
  if (shortSide < MIN_SHORT_SIDE || longSide < MIN_LONG_SIDE || longSide > MAX_SIDE) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      `L'image doit mesurer au moins ${MIN_SHORT_SIDE} px sur son petit côté et ${MIN_LONG_SIDE} px sur son grand côté, sans dépasser ${MAX_SIDE} px.`,
    );
  }

  return {
    data: file.buffer,
    mime: isPng ? "image/png" : "image/jpeg",
    width: dimensions.width,
    height: dimensions.height,
  };
}

export function parseLayout(layoutText: string): TicketLayout {
  let parsed: unknown;
  try {
    parsed = JSON.parse(layoutText);
  } catch {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      "Le champ layout doit contenir un JSON valide.",
    );
  }

  const result = layoutSchema.safeParse(parsed);
  if (!result.success) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      "La mise en page du billet est invalide.",
      result.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      })),
    );
  }

  return result.data;
}

export function validateLayoutBounds(
  layout: TicketLayout,
  width: number,
  height: number,
): void {
  const minimumQrSize = Math.ceil(Math.min(width, height) * 0.2);
  for (const [index, field] of layout.fields.entries()) {
    if (field.key === "qr") {
      if (field.size < minimumQrSize) {
        throw new AppError(
          400,
          "VALIDATION_ERROR",
          "La zone QR doit mesurer au moins 20 % du plus petit côté de l'image.",
        );
      }
      if (field.x + field.size > width || field.y + field.size > height) {
        throw new AppError(
          400,
          "VALIDATION_ERROR",
          `La zone fields[${index}] dépasse l'image.`,
        );
      }
    } else if (
      field.x + field.width > width ||
      field.y + field.height > height
    ) {
      throw new AppError(
        400,
        "VALIDATION_ERROR",
        `La zone fields[${index}] dépasse l'image.`,
      );
    }
  }
}

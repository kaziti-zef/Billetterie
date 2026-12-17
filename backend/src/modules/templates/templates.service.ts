import { Prisma } from "@prisma/client";
import type { AuthenticatedUser } from "../../types/express";
import { assertEventAccess } from "../../lib/access";
import { AppError } from "../../lib/errors";
import { prisma } from "../../lib/prisma";
import {
  parseLayout,
  validateBackground,
  validateLayoutBounds,
  type BackgroundUpload,
  type ValidatedBackground,
} from "./templateValidation";

function isPrismaErrorCode(error: unknown, code: string): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError && error.code === code
  );
}

export async function getTemplate(
  user: Pick<AuthenticatedUser, "id" | "role">,
  eventId: string,
) {
  await assertEventAccess(user, eventId);
  const template = await prisma.ticketTemplate.findUnique({
    where: { eventId },
    select: {
      width: true,
      height: true,
      layout: true,
      version: true,
      updatedAt: true,
    },
  });
  if (!template) {
    throw new AppError(
      404,
      "NOT_FOUND",
      "Aucun template n'est défini pour cet événement.",
    );
  }

  return {
    ...template,
    backgroundUrl: `/api/events/${eventId}/template/background`,
  };
}

export async function getTemplateBackground(
  user: Pick<AuthenticatedUser, "id" | "role">,
  eventId: string,
) {
  await assertEventAccess(user, eventId);
  const template = await prisma.ticketTemplate.findUnique({
    where: { eventId },
    select: {
      backgroundData: true,
      backgroundMime: true,
      version: true,
      updatedAt: true,
    },
  });
  if (!template) {
    throw new AppError(
      404,
      "NOT_FOUND",
      "Aucun template n'est défini pour cet événement.",
    );
  }
  // La date de mise à jour distingue deux templates « v1 » successifs (suppression puis recréation).
  return {
    ...template,
    etag: `"${eventId}-v${template.version}-${template.updatedAt.getTime()}"`,
  };
}

export async function saveTemplate(
  eventId: string,
  updatedById: string,
  layoutText: string,
  uploadedFile?: BackgroundUpload,
) {
  const layout = parseLayout(layoutText);
  const event = await prisma.event.findUnique({
    where: { id: eventId },
    select: { id: true },
  });
  if (!event) {
    throw new AppError(404, "NOT_FOUND", "Événement introuvable.");
  }

  const current = await prisma.ticketTemplate.findUnique({
    where: { eventId },
  });

  if (!uploadedFile && !current) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      "Une image de fond est obligatoire pour créer un template.",
    );
  }

  let background: ValidatedBackground;
  if (uploadedFile) {
    background = validateBackground(uploadedFile);
  } else if (current) {
    if (
      current.backgroundMime !== "image/png" &&
      current.backgroundMime !== "image/jpeg"
    ) {
      throw new AppError(
        500,
        "INTERNAL_ERROR",
        "Le type d'image du template est invalide.",
      );
    }
    background = {
      data: Buffer.from(current.backgroundData),
      mime: current.backgroundMime,
      width: current.width,
      height: current.height,
    };
  } else {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      "Une image de fond est obligatoire.",
    );
  }

  validateLayoutBounds(layout, background.width, background.height);

  try {
    return await prisma.ticketTemplate.upsert({
      where: { eventId },
      create: {
        eventId,
        backgroundData: Uint8Array.from(background.data),
        backgroundMime: background.mime,
        width: background.width,
        height: background.height,
        layout: layout as Prisma.InputJsonValue,
        updatedById,
        version: 1,
      },
      update: {
        backgroundData: Uint8Array.from(background.data),
        backgroundMime: background.mime,
        width: background.width,
        height: background.height,
        layout: layout as Prisma.InputJsonValue,
        updatedById,
        version: { increment: 1 },
      },
      select: {
        width: true,
        height: true,
        layout: true,
        version: true,
        updatedAt: true,
      },
    });
  } catch (error) {
    if (isPrismaErrorCode(error, "P2003")) {
      throw new AppError(404, "NOT_FOUND", "Événement introuvable.");
    }
    throw error;
  }
}

export async function deleteTemplate(eventId: string): Promise<void> {
  try {
    await prisma.ticketTemplate.delete({ where: { eventId } });
  } catch (error) {
    if (isPrismaErrorCode(error, "P2025")) {
      throw new AppError(
        404,
        "NOT_FOUND",
        "Aucun template n'est défini pour cet événement.",
      );
    }
    throw error;
  }
}

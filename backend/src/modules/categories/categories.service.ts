import { Prisma } from "@prisma/client";
import type { AuthenticatedUser } from "../../types/express";
import { assertEventAccess } from "../../lib/access";
import { AppError } from "../../lib/errors";
import { prisma } from "../../lib/prisma";
import type { CreateCategoryInput, UpdateCategoryInput } from "./categories.schemas";

const categorySelect = {
  id: true,
  name: true,
  price: true,
  seats: true,
  position: true,
  template: { select: { version: true, updatedAt: true } },
  _count: { select: { tickets: true } },
} satisfies Prisma.TicketCategorySelect;

type CategoryRow = Prisma.TicketCategoryGetPayload<{ select: typeof categorySelect }>;

function toPublic(category: CategoryRow) {
  return {
    id: category.id,
    name: category.name,
    price: category.price,
    seats: category.seats,
    position: category.position,
    hasTemplate: category.template !== null,
    templateVersion: category.template?.version ?? null,
    templateUpdatedAt: category.template?.updatedAt ?? null,
    ticketCount: category._count.tickets,
  };
}

function isPrismaErrorCode(error: unknown, code: string): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === code;
}

function nameTaken(): AppError {
  return new AppError(409, "CATEGORY_NAME_TAKEN", "Une classe porte déjà ce nom pour cet événement.");
}

/** Classe d'un événement, ou 404 (classe absente ou d'un autre événement). */
export async function findEventCategory(eventId: string, categoryId: string) {
  const category = await prisma.ticketCategory.findFirst({
    where: { id: categoryId, eventId },
    select: { id: true, eventId: true, name: true, price: true, seats: true },
  });
  if (!category) {
    throw new AppError(404, "NOT_FOUND", "Classe de billet introuvable.");
  }
  return category;
}

export async function listCategories(user: Pick<AuthenticatedUser, "id" | "role">, eventId: string) {
  await assertEventAccess(user, eventId);
  const categories = await prisma.ticketCategory.findMany({
    where: { eventId },
    select: categorySelect,
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
  });
  return categories.map((category) => {
    const data = toPublic(category);
    // Le nombre de billets toutes origines confondues n'est utile qu'à l'admin.
    return user.role === "SUPER_ADMIN" ? data : { ...data, ticketCount: undefined };
  });
}

export async function createCategory(eventId: string, input: CreateCategoryInput) {
  const event = await prisma.event.findUnique({ where: { id: eventId }, select: { id: true } });
  if (!event) throw new AppError(404, "NOT_FOUND", "Événement introuvable.");
  const last = await prisma.ticketCategory.aggregate({ where: { eventId }, _max: { position: true } });
  try {
    const category = await prisma.ticketCategory.create({
      data: { eventId, ...input, position: (last._max.position ?? -1) + 1 },
      select: categorySelect,
    });
    return toPublic(category);
  } catch (error) {
    if (isPrismaErrorCode(error, "P2002")) throw nameTaken();
    throw error;
  }
}

export async function updateCategory(eventId: string, categoryId: string, input: UpdateCategoryInput) {
  const current = await prisma.ticketCategory.findFirst({
    where: { id: categoryId, eventId },
    select: { seats: true, _count: { select: { tickets: true } } },
  });
  if (!current) throw new AppError(404, "NOT_FOUND", "Classe de billet introuvable.");
  if (input.seats !== undefined && input.seats !== current.seats && current._count.tickets > 0) {
    throw new AppError(
      422,
      "CATEGORY_IN_USE",
      "Des billets existent déjà dans cette classe : le nombre de personnes ne peut plus changer.",
    );
  }
  try {
    // Le prix modifié ne s'applique qu'aux nouveaux billets : chaque billet garde son prix de création.
    const category = await prisma.ticketCategory.update({
      where: { id: categoryId },
      data: input,
      select: categorySelect,
    });
    return toPublic(category);
  } catch (error) {
    if (isPrismaErrorCode(error, "P2002")) throw nameTaken();
    throw error;
  }
}

export async function deleteCategory(eventId: string, categoryId: string): Promise<void> {
  const current = await prisma.ticketCategory.findFirst({
    where: { id: categoryId, eventId },
    select: { _count: { select: { tickets: true } } },
  });
  if (!current) throw new AppError(404, "NOT_FOUND", "Classe de billet introuvable.");
  if (current._count.tickets > 0) {
    throw new AppError(422, "CATEGORY_IN_USE", "Des billets existent dans cette classe : elle ne peut pas être supprimée.");
  }
  const count = await prisma.ticketCategory.count({ where: { eventId } });
  if (count <= 1) {
    throw new AppError(422, "LAST_CATEGORY", "Un événement doit garder au moins une classe de billet.");
  }
  // Le template de la classe est supprimé avec elle (ON DELETE CASCADE).
  await prisma.ticketCategory.delete({ where: { id: categoryId } });
}

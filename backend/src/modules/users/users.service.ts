import argon2 from "argon2";
import { Prisma, type Role } from "@prisma/client";
import { AppError } from "../../lib/errors";
import { prisma } from "../../lib/prisma";
import type {
  CreateUserInput,
  ListUsersQuery,
  UpdateUserInput,
} from "./users.schemas";

const publicUserSelect = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  role: true,
  isActive: true,
  mustChangePassword: true,
  lastLoginAt: true,
  createdAt: true,
} satisfies Prisma.UserSelect;

function isPrismaErrorCode(error: unknown, code: string): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError && error.code === code
  );
}

function isAssignableRole(role: Role): boolean {
  return role === "GESTIONNAIRE" || role === "AGENT";
}

export async function listUsers(query: ListUsersQuery) {
  const where: Prisma.UserWhereInput = {
    ...(query.role ? { role: query.role } : {}),
    ...(query.isActive === undefined ? {} : { isActive: query.isActive }),
    ...(query.search
      ? {
          OR: [
            { email: { contains: query.search, mode: "insensitive" } },
            { firstName: { contains: query.search, mode: "insensitive" } },
            { lastName: { contains: query.search, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [data, total] = await prisma.$transaction([
    prisma.user.findMany({
      where,
      select: publicUserSelect,
      orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
    prisma.user.count({ where }),
  ]);

  return {
    data,
    pagination: { page: query.page, pageSize: query.pageSize, total },
  };
}

export async function createUser(input: CreateUserInput, createdById: string) {
  const eventIds = [...new Set(input.eventIds ?? [])];

  if (eventIds.length > 0 && !isAssignableRole(input.role)) {
    throw new AppError(
      422,
      "INVALID_ASSIGNMENT",
      "Un SUPER_ADMIN ne peut pas être affecté.",
    );
  }

  const passwordHash = await argon2.hash(input.temporaryPassword, {
    type: argon2.argon2id,
  });

  try {
    return await prisma.$transaction(async (transaction) => {
      if (eventIds.length > 0) {
        const eventsCount = await transaction.event.count({
          where: { id: { in: eventIds } },
        });
        if (eventsCount !== eventIds.length) {
          throw new AppError(
            404,
            "NOT_FOUND",
            "Un ou plusieurs événements sont introuvables.",
          );
        }
      }

      const user = await transaction.user.create({
        data: {
          email: input.email,
          firstName: input.firstName,
          lastName: input.lastName,
          role: input.role,
          passwordHash,
          mustChangePassword: true,
          createdById,
        },
        select: publicUserSelect,
      });

      if (eventIds.length > 0) {
        await transaction.eventAssignment.createMany({
          data: eventIds.map((eventId) => ({
            eventId,
            userId: user.id,
            assignedById: createdById,
          })),
        });
      }

      return user;
    });
  } catch (error) {
    if (isPrismaErrorCode(error, "P2002")) {
      throw new AppError(
        409,
        "EMAIL_TAKEN",
        "Cette adresse email est déjà utilisée.",
      );
    }
    throw error;
  }
}

export async function getUser(id: string) {
  const user = await prisma.user.findUnique({
    where: { id },
    select: {
      ...publicUserSelect,
      assignments: {
        select: {
          assignedAt: true,
          event: { select: { id: true, name: true, status: true } },
        },
        orderBy: { assignedAt: "desc" },
      },
      _count: { select: { ticketsCreated: true, scans: true } },
    },
  });

  if (!user) {
    throw new AppError(404, "NOT_FOUND", "Compte introuvable.");
  }

  const { assignments, _count, ...publicUser } = user;
  return {
    ...publicUser,
    assignedEvents: assignments.map((assignment) => ({
      ...assignment.event,
      assignedAt: assignment.assignedAt,
    })),
    counts: {
      ticketsCreated: _count.ticketsCreated,
      scans: _count.scans,
    },
  };
}

export async function updateUser(
  id: string,
  input: UpdateUserInput,
  actorId: string,
) {
  try {
    return await prisma.$transaction(async (transaction) => {
      const current = await transaction.user.findUnique({
        where: { id },
        select: { id: true, role: true, isActive: true },
      });

      if (!current) {
        throw new AppError(404, "NOT_FOUND", "Compte introuvable.");
      }

      const nextRole = input.role ?? current.role;
      const nextIsActive = input.isActive ?? current.isActive;

      if (id === actorId && (nextRole !== "SUPER_ADMIN" || !nextIsActive)) {
        throw new AppError(
          422,
          "SELF_MODIFICATION",
          "Vous ne pouvez pas retirer votre propre rôle SUPER_ADMIN ni désactiver votre compte.",
        );
      }

      const removesActiveAdmin =
        current.role === "SUPER_ADMIN" &&
        current.isActive &&
        (nextRole !== "SUPER_ADMIN" || !nextIsActive);

      if (removesActiveAdmin) {
        const activeAdmins = await transaction.user.count({
          where: { role: "SUPER_ADMIN", isActive: true },
        });
        if (activeAdmins <= 1) {
          throw new AppError(
            422,
            "SELF_MODIFICATION",
            "Au moins un compte SUPER_ADMIN doit rester actif.",
          );
        }
      }

      const user = await transaction.user.update({
        where: { id },
        data: input,
        select: publicUserSelect,
      });

      if (nextRole === "SUPER_ADMIN") {
        await transaction.eventAssignment.deleteMany({ where: { userId: id } });
      }

      return user;
    });
  } catch (error) {
    if (isPrismaErrorCode(error, "P2025")) {
      throw new AppError(404, "NOT_FOUND", "Compte introuvable.");
    }
    throw error;
  }
}

export async function resetUserPassword(
  id: string,
  temporaryPassword: string,
): Promise<void> {
  const passwordHash = await argon2.hash(temporaryPassword, {
    type: argon2.argon2id,
  });

  try {
    await prisma.user.update({
      where: { id },
      // Déconnecte toutes les sessions en cours du compte.
      data: { passwordHash, mustChangePassword: true, sessionsValidFrom: new Date() },
    });
  } catch (error) {
    if (isPrismaErrorCode(error, "P2025")) {
      throw new AppError(404, "NOT_FOUND", "Compte introuvable.");
    }
    throw error;
  }
}

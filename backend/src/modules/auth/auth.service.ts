import argon2 from "argon2";
import { randomBytes } from "node:crypto";
import jwt from "jsonwebtoken";
import type { User } from "@prisma/client";
import { env } from "../../config/env";
import { AppError } from "../../lib/errors";
import { prisma } from "../../lib/prisma";
import type { ChangePasswordInput, LoginInput } from "./auth.schemas";

const dummyPasswordHash = argon2.hash(randomBytes(32).toString("hex"), {
  type: argon2.argon2id,
});

export interface PublicUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: User["role"];
  mustChangePassword: boolean;
  isActive: boolean;
}

function toPublicUser(user: User): PublicUser {
  return {
    id: user.id,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    role: user.role,
    mustChangePassword: user.mustChangePassword,
    isActive: user.isActive,
  };
}

function createAccessToken(user: Pick<User, "id" | "role">): string {
  return jwt.sign({ role: user.role }, env.JWT_SECRET, {
    subject: user.id,
    algorithm: "HS256",
    expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions["expiresIn"],
  });
}

export async function login(input: LoginInput): Promise<{
  token: string;
  user: PublicUser;
}> {
  const user = await prisma.user.findUnique({ where: { email: input.email } });
  const hash = user?.passwordHash ?? (await dummyPasswordHash);
  const passwordMatches = await argon2.verify(hash, input.password);

  if (!user || !passwordMatches) {
    throw new AppError(
      401,
      "INVALID_CREDENTIALS",
      "Adresse email ou mot de passe incorrect.",
    );
  }

  if (!user.isActive) {
    throw new AppError(401, "UNAUTHORIZED", "Ce compte est désactivé.");
  }

  const updatedUser = await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() },
  });

  return {
    token: createAccessToken(updatedUser),
    user: toPublicUser(updatedUser),
  };
}

export async function getCurrentUser(userId: string): Promise<{
  user: PublicUser;
  assignedEventIds: string[];
}> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { assignments: { select: { eventId: true } } },
  });

  if (!user || !user.isActive) {
    throw new AppError(401, "UNAUTHORIZED", "Compte indisponible.");
  }

  return {
    user: toPublicUser(user),
    assignedEventIds: user.assignments.map((assignment) => assignment.eventId),
  };
}

export async function changePassword(
  userId: string,
  input: ChangePasswordInput,
): Promise<{ token: string; user: PublicUser }> {
  const user = await prisma.user.findUnique({ where: { id: userId } });

  if (!user || !user.isActive) {
    throw new AppError(401, "UNAUTHORIZED", "Compte indisponible.");
  }

  const currentPasswordMatches = await argon2.verify(
    user.passwordHash,
    input.currentPassword,
  );
  if (!currentPasswordMatches) {
    throw new AppError(
      401,
      "INVALID_CREDENTIALS",
      "Le mot de passe actuel est incorrect.",
    );
  }

  if (input.currentPassword === input.newPassword) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      "Le nouveau mot de passe doit être différent de l'ancien.",
    );
  }

  const passwordHash = await argon2.hash(input.newPassword, {
    type: argon2.argon2id,
  });
  const updatedUser = await prisma.user.update({
    where: { id: user.id },
    // Invalide les autres sessions ouvertes : seul le jeton renvoyé ci-dessous reste valable.
    data: { passwordHash, mustChangePassword: false, sessionsValidFrom: new Date() },
  });

  return {
    token: createAccessToken(updatedUser),
    user: toPublicUser(updatedUser),
  };
}

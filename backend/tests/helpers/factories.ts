import argon2 from "argon2";
import { randomUUID } from "node:crypto";
import type { Event, EventStatus, Role, User } from "@prisma/client";
import request from "supertest";
import { app } from "../../src/app";
import { prisma } from "../../src/lib/prisma";

interface UserOptions {
  email?: string;
  firstName?: string;
  lastName?: string;
  password?: string;
  isActive?: boolean;
  mustChangePassword?: boolean;
}

export async function createUser(
  role: Role,
  options: UserOptions = {},
): Promise<User> {
  const passwordHash = await argon2.hash(options.password ?? "TestPassword1", {
    type: argon2.argon2id,
  });

  return prisma.user.create({
    data: {
      email: options.email ?? `user-${randomUUID()}@example.test`,
      firstName: options.firstName ?? "Test",
      lastName: options.lastName ?? "User",
      passwordHash,
      role,
      isActive: options.isActive ?? true,
      mustChangePassword: options.mustChangePassword ?? false,
    },
  });
}

export async function createEvent(
  status: EventStatus,
  createdById?: string,
): Promise<Event> {
  const creatorId = createdById ?? (await createUser("SUPER_ADMIN")).id;
  return prisma.event.create({
    data: {
      name: "Événement de test",
      startsAt: new Date("2026-12-20T20:00:00.000Z"),
      status,
      createdById: creatorId,
      // Comme createEvent côté API : une classe « Standard » par défaut.
      categories: { create: { name: "Standard", price: 0, seats: 1, position: 0 } },
    },
  });
}

/** Première classe (Standard) d'un événement créé par createEvent. */
export async function firstCategoryId(eventId: string): Promise<string> {
  const category = await prisma.ticketCategory.findFirstOrThrow({
    where: { eventId },
    orderBy: { position: "asc" },
  });
  return category.id;
}

export async function assign(
  user: User,
  event: Event,
  assignedById?: string,
): Promise<void> {
  const adminId = assignedById ?? (await createUser("SUPER_ADMIN")).id;
  await prisma.eventAssignment.create({
    data: { userId: user.id, eventId: event.id, assignedById: adminId },
  });
}

let loginCounter = 0;

export async function login(
  user: User,
  password = "TestPassword1",
): Promise<string> {
  const response = await request(app)
    .post("/api/auth/login")
    // Une IP par connexion simulée : le limiteur de connexions (10 / 15 min / IP) reste actif.
    .set("X-Forwarded-For", `10.0.${Math.floor(loginCounter / 250)}.${(loginCounter++ % 250) + 1}`)
    .send({ email: user.email, password });

  const token: unknown = response.body.data?.token;
  if (response.status !== 200 || typeof token !== "string") {
    throw new Error(
      `Échec de connexion dans le test: HTTP ${response.status}.`,
    );
  }
  return token;
}

/**
 * Données de démonstration pour le développement local uniquement.
 * Crée (ou retrouve) trois comptes de test, un événement ouvert et quelques billets.
 *
 *   npm run db:seed:demo
 *
 * Comptes créés (mot de passe commun : DEMO_PASSWORD ci-dessous) :
 *   admin.demo@billetterie.test        SUPER_ADMIN
 *   gestionnaire.demo@billetterie.test GESTIONNAIRE
 *   agent.demo@billetterie.test        AGENT
 */
import argon2 from "argon2";
import type { Role } from "@prisma/client";
import { env } from "../src/config/env";
import { prisma } from "../src/lib/prisma";
import { generateQrToken, generateTicketReference } from "../src/lib/token";

const DEMO_PASSWORD = "Demo2026pass";
const EVENT_NAME = "Soirée de démonstration";

const accounts: { email: string; firstName: string; lastName: string; role: Role }[] = [
  { email: "admin.demo@billetterie.test", firstName: "Alice", lastName: "Admin", role: "SUPER_ADMIN" },
  { email: "gestionnaire.demo@billetterie.test", firstName: "Gaëlle", lastName: "Ngono", role: "GESTIONNAIRE" },
  { email: "agent.demo@billetterie.test", firstName: "Awa", lastName: "Mbarga", role: "AGENT" },
];

const people = [
  ["Jean-Paul", "Mbarga", "+237690000001"],
  ["Christelle", "Eto'o", "+237690000002"],
  ["Samuel", "Nkoulou", "+237690000003"],
  ["Brenda", "Fotso", "+237690000004"],
] as const;

async function main(): Promise<void> {
  // Ces comptes ont un mot de passe connu : uniquement sur une base locale, jamais en production.
  const host = new URL(env.DATABASE_URL).hostname;
  if (env.NODE_ENV === "production" || !["localhost", "127.0.0.1", "::1", "[::1]"].includes(host)) {
    throw new Error("Le seed de démonstration est réservé à une base PostgreSQL locale (hors production).");
  }

  const passwordHash = await argon2.hash(DEMO_PASSWORD, { type: argon2.argon2id });
  const users = [];
  for (const account of accounts) {
    users.push(
      await prisma.user.upsert({
        where: { email: account.email },
        update: {},
        create: { ...account, passwordHash, mustChangePassword: false },
      }),
    );
  }
  const [admin, manager, agent] = users;

  let event = await prisma.event.findFirst({ where: { name: EVENT_NAME } });
  if (!event) {
    const startsAt = new Date();
    startsAt.setDate(startsAt.getDate() + 3);
    startsAt.setHours(20, 0, 0, 0);
    event = await prisma.event.create({
      data: {
        name: EVENT_NAME,
        location: "Douala, Akwa",
        startsAt,
        status: "OUVERT",
        createdById: admin.id,
        categories: {
          create: [
            { name: "Standard", price: 5000, seats: 1, position: 0 },
            { name: "VIP", price: 15000, seats: 1, position: 1 },
            { name: "Couple", price: 8000, seats: 2, position: 2 },
          ],
        },
      },
    });
  }
  const standard = await prisma.ticketCategory.findFirstOrThrow({
    where: { eventId: event.id },
    orderBy: { position: "asc" },
  });

  for (const user of [manager, agent]) {
    await prisma.eventAssignment.upsert({
      where: { eventId_userId: { eventId: event.id, userId: user.id } },
      update: {},
      create: { eventId: event.id, userId: user.id, assignedById: admin.id },
    });
  }

  const existing = await prisma.ticket.count({ where: { eventId: event.id } });
  if (existing === 0) {
    for (const [firstName, lastName, phone] of people) {
      await prisma.ticket.create({
        data: {
          eventId: event.id,
          firstName,
          lastName,
          phone,
          categoryId: standard.id,
          price: standard.price,
          reference: generateTicketReference(),
          qrToken: generateQrToken(),
          createdById: manager.id,
        },
      });
    }
  }

  console.info(`Données de démo prêtes : 3 comptes, l'événement « ${EVENT_NAME} ».`);
}

main()
  .catch((error: unknown) => {
    console.error("Échec du seed de démonstration.", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

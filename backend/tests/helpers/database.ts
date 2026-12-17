import { env } from "../../src/config/env";
import { prisma } from "../../src/lib/prisma";

export async function resetDatabase(): Promise<void> {
  const url = env.DATABASE_URL_TEST;
  if (!url) {
    throw new Error(
      "DATABASE_URL_TEST est obligatoire pour les tests d'intégration.",
    );
  }

  const parsedUrl = new URL(url);
  const localHosts = new Set(["localhost", "127.0.0.1", "[::1]"]);
  const databaseName = decodeURIComponent(parsedUrl.pathname.slice(1));
  if (
    !localHosts.has(parsedUrl.hostname) ||
    databaseName !== "billetterie_test"
  ) {
    throw new Error(
      "La remise à zéro est limitée à la base locale billetterie_test.",
    );
  }

  // Vérifie la base réellement connectée (et pas seulement la variable d'environnement) :
  // si NODE_ENV n'était pas "test", le client pointerait sur la base de développement.
  const [{ current_database: connected }] = await prisma.$queryRaw<
    { current_database: string }[]
  >`SELECT current_database()`;
  if (connected !== "billetterie_test") {
    throw new Error(
      `Remise à zéro refusée : le client est connecté à « ${connected} » et non à billetterie_test (NODE_ENV=test ?).`,
    );
  }

  await prisma.scan.deleteMany();
  await prisma.ticketTemplate.deleteMany();
  await prisma.eventAssignment.deleteMany();
  await prisma.ticket.deleteMany();
  await prisma.ticketCategory.deleteMany();
  await prisma.event.deleteMany();
  await prisma.user.deleteMany();
}

export async function disconnectDatabase(): Promise<void> {
  await prisma.$disconnect();
}

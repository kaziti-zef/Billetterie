import argon2 from "argon2";
import { env } from "../src/config/env";
import { prisma } from "../src/lib/prisma";

async function seedSuperAdmin(): Promise<void> {
  const existingSuperAdmin = await prisma.user.findFirst({
    where: { role: "SUPER_ADMIN" },
    select: { id: true },
  });

  if (existingSuperAdmin) {
    console.info("Un compte SUPER_ADMIN existe déjà ; aucun changement effectué.");
    return;
  }

  const passwordHash = await argon2.hash(env.SUPERADMIN_PASSWORD, {
    type: argon2.argon2id,
  });

  await prisma.user.create({
    data: {
      email: env.SUPERADMIN_EMAIL.trim().toLowerCase(),
      passwordHash,
      firstName: env.SUPERADMIN_FIRSTNAME.trim(),
      lastName: env.SUPERADMIN_LASTNAME.trim(),
      role: "SUPER_ADMIN",
      mustChangePassword: true,
    },
  });

  console.info("Compte SUPER_ADMIN créé.");
}

seedSuperAdmin()
  .catch((error: unknown) => {
    console.error("Échec du seed SUPER_ADMIN.", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

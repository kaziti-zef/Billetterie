import { PrismaClient } from "@prisma/client";
import { env } from "../config/env";

const databaseUrl =
  env.NODE_ENV === "test" ? env.DATABASE_URL_TEST : env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("DATABASE_URL_TEST est obligatoire lorsque NODE_ENV=test.");
}

export const prisma = new PrismaClient({ datasourceUrl: databaseUrl });

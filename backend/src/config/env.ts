import "dotenv/config";
import { isSupportedCountry } from "libphonenumber-js";
import { z } from "zod";

const postgresUrlSchema = z
  .string()
  .url()
  .refine(
    (value) =>
      value.startsWith("postgresql://") || value.startsWith("postgres://"),
    "Doit être une URL PostgreSQL.",
  );

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]),
  PORT: z.coerce.number().int().min(1).max(65535),
  DATABASE_URL: postgresUrlSchema,
  DIRECT_DATABASE_URL: postgresUrlSchema,
  DATABASE_URL_TEST: postgresUrlSchema.optional(),
  JWT_SECRET: z.string().min(32),
  JWT_EXPIRES_IN: z
    .string()
    .regex(/^[1-9]\d*[smhd]$/, "Doit être une durée telle que 12h"),
  CORS_ORIGIN: z
    .string()
    .min(1)
    .transform((value) => value.split(",").map((origin) => origin.trim()))
    .refine(
      (origins) =>
        origins.every((origin) => {
          try {
            const url = new URL(origin);
            return url.protocol === "http:" || url.protocol === "https:";
          } catch {
            return false;
          }
        }),
      "Doit contenir une ou plusieurs origines HTTP/HTTPS séparées par des virgules",
    ),
  DEFAULT_PHONE_COUNTRY: z
    .string()
    .length(2)
    .transform((value) => value.toUpperCase())
    .refine(
      isSupportedCountry,
      "Code pays invalide pour la normalisation téléphonique.",
    ),
  APP_TIMEZONE: z.string().refine((value) => {
    try {
      new Intl.DateTimeFormat("en", { timeZone: value });
      return true;
    } catch {
      return false;
    }
  }, "Fuseau horaire IANA invalide"),
  SUPERADMIN_EMAIL: z.string().email(),
  SUPERADMIN_PASSWORD: z.string().min(1),
  SUPERADMIN_FIRSTNAME: z.string().min(1),
  SUPERADMIN_LASTNAME: z.string().min(1),
});

const parsedEnv = envSchema.safeParse(process.env);

if (!parsedEnv.success) {
  const issues = parsedEnv.error.issues
    .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
    .join("\n");
  throw new Error(`Configuration d'environnement invalide :\n${issues}`);
}

export const env = parsedEnv.data;

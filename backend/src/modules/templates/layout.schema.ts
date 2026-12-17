import { z } from "zod";

const colorSchema = z
  .string()
  .regex(/^#[0-9A-Fa-f]{6}$/, "Couleur hexadécimale invalide.");

const textFieldSchema = z
  .object({
    key: z.enum([
      "lastName",
      "firstName",
      "fullName",
      "secondFullName",
      "phone",
      "eventName",
      "eventDate",
      "eventTime",
      "eventLocation",
      "reference",
      "category",
      "price",
      "customText",
    ]),
    x: z.number().int().min(0),
    y: z.number().int().min(0),
    width: z.number().int().min(10),
    height: z.number().int().min(10),
    fontFamily: z.enum([
      "Montserrat",
      "Inter",
      "Playfair Display",
      "Roboto Mono",
    ]),
    fontWeight: z.union([z.literal(400), z.literal(700)]),
    fontSize: z.number().int().min(8).max(300),
    minFontSize: z.number().int().min(8).max(300),
    color: colorSchema,
    align: z.enum(["left", "center", "right"]),
    uppercase: z.boolean(),
    text: z.string().min(1).max(200).optional(),
    /** Libellé affiché en petit au-dessus de la valeur (ex. « Nom », « Date »). */
    label: z.string().trim().min(1).max(40).optional(),
  })
  .strict()
  .superRefine((field, context) => {
    if (field.minFontSize > field.fontSize) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["minFontSize"],
        message:
          "La taille minimale doit être inférieure ou égale à la taille de police.",
      });
    }

    if (field.key === "customText" && field.text === undefined) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["text"],
        message: "Le texte est obligatoire pour le champ customText.",
      });
    }

    if (field.key !== "customText" && field.text !== undefined) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["text"],
        message: "La propriété text est réservée au champ customText.",
      });
    }
  });

const qrFieldSchema = z
  .object({
    key: z.literal("qr"),
    x: z.number().int().min(0),
    y: z.number().int().min(0),
    size: z.number().int().min(200),
    margin: z.number().int().min(0).max(64),
    darkColor: colorSchema,
    lightColor: colorSchema,
  })
  .strict();

export const layoutFieldSchema = z.union([textFieldSchema, qrFieldSchema]);

/**
 * Couleur d'interface choisie par l'admin pour les gestionnaires et agents (optionnelle).
 * `mode` est une ancienne clé, encore acceptée pour ne pas invalider les templates déjà enregistrés,
 * mais ignorée : le thème clair/sombre est désormais un choix de chaque utilisateur.
 */
export const layoutThemeSchema = z
  .object({
    primary: colorSchema.optional(),
    mode: z.enum(["light", "dark"]).optional(),
  })
  .strict();

export const layoutSchema = z
  .object({
    schemaVersion: z.literal(1),
    fields: z.array(layoutFieldSchema).min(1).max(30),
    theme: layoutThemeSchema.optional(),
  })
  .strict()
  .superRefine((layout, context) => {
    const qrCount = layout.fields.filter((field) => field.key === "qr").length;
    if (qrCount !== 1) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["fields"],
        message: "Le template doit contenir exactement un champ QR.",
      });
    }
  });

export type TicketLayout = z.infer<typeof layoutSchema>;

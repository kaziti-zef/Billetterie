import { z } from "zod";

const color = z.string().regex(/^#[0-9A-Fa-f]{6}$/);
const textField = z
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
    fontFamily: z.enum(["Montserrat", "Inter", "Playfair Display", "Roboto Mono"]),
    fontWeight: z.union([z.literal(400), z.literal(700)]),
    fontSize: z.number().int().min(8).max(300),
    minFontSize: z.number().int().min(8).max(300),
    color,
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
        message: "La taille minimale doit être inférieure ou égale à la taille de police.",
      });
    }
    if (field.key === "customText" && field.text === undefined) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["text"],
        message: "Le texte est obligatoire pour un champ personnalisé.",
      });
    }
    if (field.key !== "customText" && field.text !== undefined) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["text"],
        message: "Le texte est réservé au champ personnalisé.",
      });
    }
  });

const qrField = z
  .object({
    key: z.literal("qr"),
    x: z.number().int().min(0),
    y: z.number().int().min(0),
    size: z.number().int().min(200),
    margin: z.number().int().min(0).max(64),
    darkColor: color,
    lightColor: color,
  })
  .strict();

export const layoutFieldSchema = z.union([textField, qrField]);
/**
 * Couleur d'interface choisie par l'admin (optionnelle). `mode` : ancienne clé, acceptée pour
 * les templates déjà enregistrés mais ignorée (le clair/sombre est un choix de l'utilisateur).
 */
export const layoutThemeSchema = z
  .object({ primary: color.optional(), mode: z.enum(["light", "dark"]).optional() })
  .strict();
export const layoutSchema = z
  .object({
    schemaVersion: z.literal(1),
    fields: z.array(layoutFieldSchema).min(1).max(30),
    theme: layoutThemeSchema.optional(),
  })
  .strict()
  .superRefine((layout, context) => {
    if (layout.fields.filter((field) => field.key === "qr").length !== 1) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["fields"],
        message: "Le template doit contenir exactement un champ QR.",
      });
    }
  });

export type LayoutField = z.infer<typeof layoutFieldSchema>;
export type TextLayoutField = Extract<LayoutField, { fontFamily: string }>;
export type QrLayoutField = Extract<LayoutField, { key: "qr" }>;
export type TicketLayout = z.infer<typeof layoutSchema>;

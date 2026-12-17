import { z } from "zod";

const eventId = z.string().uuid();
const gateSchema = z.string().trim().min(1).max(100).optional();

export const scanInputSchema = z
  .object({
    eventId,
    rawToken: z.string().min(1).max(2000),
    gate: gateSchema,
  })
  .strict();

export const scanByReferenceSchema = z
  .object({
    eventId,
    reference: z.string().trim().min(1).max(50),
    gate: gateSchema,
  })
  .strict();

export const scanIdParamsSchema = z.object({ id: z.string().uuid() });

export const scanDecisionSchema = z
  .object({
    decision: z.enum(["ACCEPTE", "REFUSE"]),
    note: z.string().trim().max(500).optional(),
  })
  .strict();

export const eventScansParamsSchema = z.object({ eventId });

export const listScansQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
    result: z
      .enum([
        "INCONNU",
        "ANNULE",
        "EVENEMENT_FERME",
        "AUTRE_EVENEMENT",
        "PREMIERE_ENTREE",
        "REENTREE",
        "DOUBLON_SUSPECT",
      ])
      .optional(),
    decision: z.enum(["ACCEPTE", "REFUSE"]).optional(),
    scannedById: z.string().uuid().optional(),
    from: z
      .string()
      .datetime({ offset: true })
      .transform((value) => new Date(value))
      .optional(),
    to: z
      .string()
      .datetime({ offset: true })
      .transform((value) => new Date(value))
      .optional(),
  })
  .superRefine((query, context) => {
    if (query.from && query.to && query.from > query.to) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["to"],
        message:
          "La date de fin du filtre doit être postérieure à la date de début.",
      });
    }
  });

export type ScanInput = z.infer<typeof scanInputSchema>;
export type ScanByReferenceInput = z.infer<typeof scanByReferenceSchema>;
export type ScanDecisionInput = z.infer<typeof scanDecisionSchema>;
export type ListScansQuery = z.infer<typeof listScansQuerySchema>;

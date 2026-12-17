import { z } from "zod";

const personName = z
  .string()
  .trim()
  .transform((value) => value.replace(/\s+/g, " "))
  .pipe(z.string().min(1).max(100));

export const eventTicketsParamsSchema = z.object({
  eventId: z.string().uuid(),
});
export const ticketIdParamsSchema = z.object({ id: z.string().uuid() });

export const createTicketSchema = z
  .object({
    firstName: personName,
    lastName: personName,
    phone: z.string().trim().min(1),
    /** Classe du billet ; par défaut, la première classe de l'événement. */
    categoryId: z.string().uuid().optional(),
    /** Deuxième personne, obligatoire pour une classe à 2 places (billet couple). */
    secondFirstName: personName.optional(),
    secondLastName: personName.optional(),
    force: z.boolean().default(false),
  })
  .strict();

export const updateTicketSchema = z
  .object({
    firstName: personName.optional(),
    lastName: personName.optional(),
    phone: z.string().trim().min(1).optional(),
    secondFirstName: personName.optional(),
    secondLastName: personName.optional(),
  })
  .strict()
  .refine(
    (value) => Object.keys(value).length > 0,
    "Au moins un champ doit être fourni.",
  );

export const cancelTicketSchema = z
  .object({ reason: z.string().trim().min(3) })
  .strict();

export const listTicketsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(100).optional(),
  status: z.enum(["VALIDE", "ANNULE"]).optional(),
  categoryId: z.string().uuid().optional(),
  entered: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
});

export type CreateTicketInput = z.infer<typeof createTicketSchema>;
export type UpdateTicketInput = z.infer<typeof updateTicketSchema>;
export type ListTicketsQuery = z.infer<typeof listTicketsQuerySchema>;

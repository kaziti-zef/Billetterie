import { z } from "zod";

const dateSchema = z
  .string()
  .datetime({ offset: true })
  .transform((value) => new Date(value));

const eventFields = {
  name: z.string().trim().min(1),
  location: z.string().trim().optional().nullable(),
  startsAt: dateSchema,
  endsAt: dateSchema.optional().nullable(),
  duplicateWindowMinutes: z.number().int().min(0).max(60).optional(),
  maxEntriesPerTicket: z.number().int().min(1).nullable().optional(),
};

function validateEventDates<
  T extends { startsAt?: Date; endsAt?: Date | null },
>(value: T, context: z.RefinementCtx): void {
  if (value.startsAt && value.endsAt && value.endsAt <= value.startsAt) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["endsAt"],
      message: "La date de fin doit être postérieure à la date de début.",
    });
  }
}

export const eventIdParamsSchema = z.object({ id: z.string().uuid() });

export const listEventsQuerySchema = z.object({
  status: z.enum(["BROUILLON", "OUVERT", "CLOTURE"]).optional(),
});

export const createEventSchema = z
  .object(eventFields)
  .strict()
  .superRefine(validateEventDates);

export const updateEventSchema = z
  .object({
    name: eventFields.name.optional(),
    location: eventFields.location,
    startsAt: eventFields.startsAt.optional(),
    endsAt: eventFields.endsAt,
    duplicateWindowMinutes: eventFields.duplicateWindowMinutes,
    maxEntriesPerTicket: eventFields.maxEntriesPerTicket,
  })
  .strict()
  .refine(
    (value) => Object.keys(value).length > 0,
    "Au moins un champ doit être fourni.",
  )
  .superRefine(validateEventDates);

export const eventStatusSchema = z
  .object({ status: z.enum(["BROUILLON", "OUVERT", "CLOTURE"]) })
  .strict();

export const assignmentsSchema = z
  .object({ userIds: z.array(z.string().uuid()).min(1).max(200) })
  .strict();

export type CreateEventInput = z.infer<typeof createEventSchema>;
export type UpdateEventInput = z.infer<typeof updateEventSchema>;
export type ListEventsQuery = z.infer<typeof listEventsQuerySchema>;

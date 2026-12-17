import { z } from "zod";

const nameSchema = z
  .string()
  .trim()
  .transform((value) => value.replace(/\s+/g, " "))
  .pipe(z.string().min(1).max(60));

/** Prix en francs CFA : entier, de 0 (gratuit) à 10 000 000. */
const priceSchema = z.number().int().min(0).max(10_000_000);

/** Personnes par billet : 1, ou 2 pour un billet couple (un seul QR, deux noms). */
const seatsSchema = z.union([z.literal(1), z.literal(2)]);

export const eventCategoriesParamsSchema = z.object({
  eventId: z.string().uuid(),
});

export const categoryParamsSchema = z.object({
  eventId: z.string().uuid(),
  categoryId: z.string().uuid(),
});

export const createCategorySchema = z
  .object({ name: nameSchema, price: priceSchema, seats: seatsSchema.default(1) })
  .strict();

export const updateCategorySchema = z
  .object({
    name: nameSchema.optional(),
    price: priceSchema.optional(),
    seats: seatsSchema.optional(),
    position: z.number().int().min(0).max(1000).optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, "Au moins un champ doit être fourni.");

export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;

import { z } from "zod";

/** Le template appartient à une classe de billet : /api/events/:eventId/categories/:categoryId/template. */
export const templateEventParamsSchema = z.object({
  eventId: z.string().uuid(),
  categoryId: z.string().uuid(),
});

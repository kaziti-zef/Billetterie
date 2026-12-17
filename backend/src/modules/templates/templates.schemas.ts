import { z } from "zod";

export const templateEventParamsSchema = z.object({
  eventId: z.string().uuid(),
});

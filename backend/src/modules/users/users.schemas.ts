import { z } from "zod";
import { passwordSchema } from "../auth/auth.schemas";

const nameSchema = z
  .string()
  .trim()
  .transform((value) => value.replace(/\s+/g, " "))
  .pipe(z.string().min(1).max(100));

export const userIdParamsSchema = z.object({ id: z.string().uuid() });

export const listUsersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(100).optional(),
  role: z.enum(["SUPER_ADMIN", "GESTIONNAIRE", "AGENT"]).optional(),
  isActive: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
});

export const createUserSchema = z
  .object({
    email: z
      .string()
      .trim()
      .email()
      .transform((value) => value.toLowerCase()),
    firstName: nameSchema,
    lastName: nameSchema,
    role: z.enum(["SUPER_ADMIN", "GESTIONNAIRE", "AGENT"]),
    temporaryPassword: passwordSchema,
    eventIds: z.array(z.string().uuid()).max(200).optional(),
  })
  .strict();

export const updateUserSchema = z
  .object({
    firstName: nameSchema.optional(),
    lastName: nameSchema.optional(),
    role: z.enum(["SUPER_ADMIN", "GESTIONNAIRE", "AGENT"]).optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine(
    (value) => Object.keys(value).length > 0,
    "Au moins un champ doit être fourni.",
  );

export const resetPasswordSchema = z
  .object({ temporaryPassword: passwordSchema })
  .strict();

export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
export type ListUsersQuery = z.infer<typeof listUsersQuerySchema>;

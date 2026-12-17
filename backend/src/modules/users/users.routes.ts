import { Router } from "express";
import { requireRole } from "../../middlewares/requireRole";
import {
  validateBody,
  validateParams,
  validateQuery,
} from "../../middlewares/validate";
import {
  createUserController,
  getUserController,
  listUsersController,
  resetUserPasswordController,
  updateUserController,
} from "./users.controller";
import {
  createUserSchema,
  listUsersQuerySchema,
  resetPasswordSchema,
  updateUserSchema,
  userIdParamsSchema,
} from "./users.schemas";

export const usersRouter = Router();

usersRouter.use(requireRole("SUPER_ADMIN"));
usersRouter.get("/", validateQuery(listUsersQuerySchema), listUsersController);
usersRouter.post("/", validateBody(createUserSchema), createUserController);
usersRouter.get("/:id", validateParams(userIdParamsSchema), getUserController);
usersRouter.patch(
  "/:id",
  validateParams(userIdParamsSchema),
  validateBody(updateUserSchema),
  updateUserController,
);
usersRouter.post(
  "/:id/reset-password",
  validateParams(userIdParamsSchema),
  validateBody(resetPasswordSchema),
  resetUserPasswordController,
);

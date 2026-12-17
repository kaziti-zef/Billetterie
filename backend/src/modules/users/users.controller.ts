import type { Request, RequestHandler } from "express";
import { AppError } from "../../lib/errors";
import { asyncHandler } from "../../middlewares/asyncHandler";
import {
  createUser,
  getUser,
  listUsers,
  resetUserPassword,
  updateUser,
} from "./users.service";
import { listUsersQuerySchema } from "./users.schemas";

function requireActorId(req: Request): string {
  if (!req.user) {
    throw new AppError(401, "UNAUTHORIZED", "Authentification requise.");
  }
  return req.user.id;
}

export const listUsersController: RequestHandler = asyncHandler(
  async (req, res) => {
    const query = listUsersQuerySchema.parse(req.query);
    const result = await listUsers(query);
    res.status(200).json(result);
  },
);

export const createUserController: RequestHandler = asyncHandler(
  async (req, res) => {
    const user = await createUser(req.body, requireActorId(req));
    res.status(201).json({ data: user });
  },
);

export const getUserController: RequestHandler = asyncHandler(
  async (req, res) => {
    const user = await getUser(req.params.id);
    res.status(200).json({ data: user });
  },
);

export const updateUserController: RequestHandler = asyncHandler(
  async (req, res) => {
    const user = await updateUser(req.params.id, req.body, requireActorId(req));
    res.status(200).json({ data: user });
  },
);

export const resetUserPasswordController: RequestHandler = asyncHandler(
  async (req, res) => {
    await resetUserPassword(req.params.id, req.body.temporaryPassword);
    res
      .status(200)
      .json({ data: { message: "Mot de passe temporaire défini." } });
  },
);

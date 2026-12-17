import type { Request, RequestHandler } from "express";
import { AppError } from "../../lib/errors";
import { asyncHandler } from "../../middlewares/asyncHandler";
import { changePassword, getCurrentUser, login } from "./auth.service";

function getUserId(req: Request): string {
  if (!req.user) {
    throw new AppError(401, "UNAUTHORIZED", "Authentification requise.");
  }
  return req.user.id;
}

export const loginController: RequestHandler = asyncHandler(
  async (req, res) => {
    const data = await login(req.body);
    res.status(200).json({ data });
  },
);

export const meController: RequestHandler = asyncHandler(async (req, res) => {
  const data = await getCurrentUser(getUserId(req));
  res.status(200).json({ data });
});

export const changePasswordController: RequestHandler = asyncHandler(
  async (req, res) => {
    const data = await changePassword(getUserId(req), req.body);
    res.status(200).json({ data });
  },
);

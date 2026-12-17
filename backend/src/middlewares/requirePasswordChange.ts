import type { RequestHandler } from "express";
import { AppError } from "../lib/errors";

export const requirePasswordChange: RequestHandler = (req, _res, next) => {
  if (
    req.user?.mustChangePassword &&
    !(req.method === "GET" && req.path === "/auth/me") &&
    !(req.method === "POST" && req.path === "/auth/change-password")
  ) {
    next(
      new AppError(
        403,
        "PASSWORD_CHANGE_REQUIRED",
        "Vous devez changer votre mot de passe avant de continuer.",
      ),
    );
    return;
  }

  next();
};

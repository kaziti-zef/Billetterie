import type { Role } from "@prisma/client";
import type { RequestHandler } from "express";
import { AppError } from "../lib/errors";

export function requireRole(...roles: Role[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) {
      next(new AppError(401, "UNAUTHORIZED", "Authentification requise."));
      return;
    }

    if (!roles.includes(req.user.role)) {
      next(new AppError(403, "FORBIDDEN", "Action non autorisée."));
      return;
    }

    next();
  };
}

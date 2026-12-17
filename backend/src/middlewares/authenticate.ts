import type { RequestHandler } from "express";
import jwt, { type JwtPayload } from "jsonwebtoken";
import { env } from "../config/env";
import { AppError } from "../lib/errors";
import { prisma } from "../lib/prisma";
import { asyncHandler } from "./asyncHandler";

export const authenticate: RequestHandler = asyncHandler(
  async (req, _res, next) => {
    const authorization = req.header("authorization");
    const match = authorization?.match(/^Bearer\s+(.+)$/i);

    if (!match) {
      next(new AppError(401, "UNAUTHORIZED", "Authentification requise."));
      return;
    }

    let payload: JwtPayload;
    try {
      const verified = jwt.verify(match[1], env.JWT_SECRET, { algorithms: ["HS256"] });
      if (typeof verified === "string" || typeof verified.sub !== "string") {
        next(new AppError(401, "UNAUTHORIZED", "Jeton invalide ou expiré."));
        return;
      }
      payload = verified;
    } catch {
      next(new AppError(401, "UNAUTHORIZED", "Jeton invalide ou expiré."));
      return;
    }

    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        role: true,
        isActive: true,
        mustChangePassword: true,
        sessionsValidFrom: true,
      },
    });

    if (!user || !user.isActive) {
      next(new AppError(401, "UNAUTHORIZED", "Compte indisponible."));
      return;
    }

    // Jeton émis avant un changement ou une réinitialisation du mot de passe : refusé.
    const issuedAt = typeof payload.iat === "number" ? payload.iat : 0;
    if (user.sessionsValidFrom && issuedAt < Math.floor(user.sessionsValidFrom.getTime() / 1000)) {
      next(new AppError(401, "UNAUTHORIZED", "Session expirée, reconnectez-vous."));
      return;
    }

    req.user = {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      role: user.role,
      isActive: user.isActive,
      mustChangePassword: user.mustChangePassword,
    };
    next();
  },
);

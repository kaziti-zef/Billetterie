import cors from "cors";
import express from "express";
import helmet from "helmet";
import pinoHttp from "pino-http";
import { env } from "./config/env";
import { AppError } from "./lib/errors";
import { errorHandler } from "./middlewares/errorHandler";
import { authenticate } from "./middlewares/authenticate";
import { requirePasswordChange } from "./middlewares/requirePasswordChange";
import { logger } from "./lib/logger";
import { prisma } from "./lib/prisma";
import { authRouter } from "./modules/auth/auth.routes";
import { usersRouter } from "./modules/users/users.routes";
import { eventsRouter } from "./modules/events/events.routes";
import {
  eventTicketsRouter,
  ticketsRouter,
} from "./modules/tickets/tickets.routes";
import { eventScansRouter, scansRouter } from "./modules/scans/scans.routes";
import { templatesRouter } from "./modules/templates/templates.routes";
import { categoriesRouter } from "./modules/categories/categories.routes";

export const app = express();

app.set("trust proxy", 1);
app.use(
  pinoHttp({
    logger,
    // Journal minimal : pas d'en-têtes, et l'URL sans sa query (une recherche peut contenir un téléphone).
    serializers: {
      req: (req: { id: unknown; method: string; url: string }) => ({
        id: req.id,
        method: req.method,
        url: req.url.split("?")[0],
      }),
      res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
    },
  }),
);
app.use(helmet());
app.use(
  cors({
    origin(origin, callback) {
      if (origin === undefined || env.CORS_ORIGIN.includes(origin)) {
        callback(null, true);
        return;
      }

      callback(null, false);
    },
  }),
);
app.use(express.json({ limit: "100kb" }));

app.get("/api/health", (_req, res, next) => {
  prisma.$queryRaw`SELECT 1`
    .then(() => res.status(200).json({ status: "ok" }))
    .catch(next);
});

app.use("/api/auth", authRouter);
app.use("/api", authenticate, requirePasswordChange);
app.use("/api/users", usersRouter);
app.use("/api/events", eventsRouter);
app.use("/api/events/:eventId/tickets", eventTicketsRouter);
app.use("/api/tickets", ticketsRouter);
app.use("/api/scans", scansRouter);
app.use("/api/events/:eventId/scans", eventScansRouter);
app.use("/api/events/:eventId/categories/:categoryId/template", templatesRouter);
app.use("/api/events/:eventId/categories", categoriesRouter);

app.use((_req, _res, next) => {
  next(new AppError(404, "NOT_FOUND", "Ressource introuvable."));
});

app.use(errorHandler);

import { Router } from "express";
import rateLimit from "express-rate-limit";
import { requireRole } from "../../middlewares/requireRole";
import {
  validateBody,
  validateParams,
  validateQuery,
} from "../../middlewares/validate";
import {
  decideScanController,
  listEventScansController,
  listMyEventScansController,
  scanByReferenceController,
  scanController,
} from "./scans.controller";
import {
  eventScansParamsSchema,
  scanByReferenceSchema,
  scanDecisionSchema,
  scanIdParamsSchema,
  scanInputSchema,
  listScansQuerySchema,
} from "./scans.schemas";

const scansRateLimit = rateLimit({
  windowMs: 60_000,
  limit: 60,
  keyGenerator: (req) => req.user?.id ?? "unauthenticated",
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: {
    error: {
      code: "TOO_MANY_REQUESTS",
      message: "Trop de scans. Réessayez dans une minute.",
    },
  },
});

export const scansRouter = Router();

scansRouter.post(
  "/",
  requireRole("SUPER_ADMIN", "AGENT"),
  scansRateLimit,
  validateBody(scanInputSchema),
  scanController,
);
scansRouter.post(
  "/by-reference",
  requireRole("SUPER_ADMIN", "AGENT"),
  scansRateLimit,
  validateBody(scanByReferenceSchema),
  scanByReferenceController,
);
scansRouter.post(
  "/:id/decision",
  requireRole("SUPER_ADMIN", "AGENT"),
  scansRateLimit,
  validateParams(scanIdParamsSchema),
  validateBody(scanDecisionSchema),
  decideScanController,
);

export const eventScansRouter = Router({ mergeParams: true });

eventScansRouter.get(
  "/mine",
  requireRole("AGENT"),
  validateParams(eventScansParamsSchema),
  listMyEventScansController,
);
eventScansRouter.get(
  "/",
  requireRole("SUPER_ADMIN"),
  validateParams(eventScansParamsSchema),
  validateQuery(listScansQuerySchema),
  listEventScansController,
);

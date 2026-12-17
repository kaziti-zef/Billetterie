import { Router } from "express";
import { z } from "zod";
import { requireRole } from "../../middlewares/requireRole";
import {
  validateBody,
  validateParams,
  validateQuery,
} from "../../middlewares/validate";
import {
  addAssignmentsController,
  changeEventStatusController,
  createEventController,
  eventStatsController,
  getEventController,
  listAssignmentsController,
  listEventsController,
  removeAssignmentController,
  updateEventController,
} from "./events.controller";
import {
  assignmentsSchema,
  createEventSchema,
  eventIdParamsSchema,
  eventStatusSchema,
  listEventsQuerySchema,
  updateEventSchema,
} from "./events.schemas";

export const eventsRouter = Router();

eventsRouter.get(
  "/",
  validateQuery(listEventsQuerySchema),
  listEventsController,
);
eventsRouter.post(
  "/",
  requireRole("SUPER_ADMIN"),
  validateBody(createEventSchema),
  createEventController,
);
eventsRouter.get(
  "/:id",
  validateParams(eventIdParamsSchema),
  getEventController,
);
eventsRouter.patch(
  "/:id",
  requireRole("SUPER_ADMIN"),
  validateParams(eventIdParamsSchema),
  validateBody(updateEventSchema),
  updateEventController,
);
eventsRouter.post(
  "/:id/status",
  requireRole("SUPER_ADMIN"),
  validateParams(eventIdParamsSchema),
  validateBody(eventStatusSchema),
  changeEventStatusController,
);
eventsRouter.get(
  "/:id/assignments",
  requireRole("SUPER_ADMIN"),
  validateParams(eventIdParamsSchema),
  listAssignmentsController,
);
eventsRouter.post(
  "/:id/assignments",
  requireRole("SUPER_ADMIN"),
  validateParams(eventIdParamsSchema),
  validateBody(assignmentsSchema),
  addAssignmentsController,
);
eventsRouter.delete(
  "/:id/assignments/:userId",
  requireRole("SUPER_ADMIN"),
  validateParams(
    z.object({ id: z.string().uuid(), userId: z.string().uuid() }),
  ),
  removeAssignmentController,
);
eventsRouter.get(
  "/:id/stats",
  requireRole("SUPER_ADMIN"),
  validateParams(eventIdParamsSchema),
  eventStatsController,
);

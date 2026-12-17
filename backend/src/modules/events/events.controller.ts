import type { Request, RequestHandler } from "express";
import { AppError } from "../../lib/errors";
import { asyncHandler } from "../../middlewares/asyncHandler";
import {
  addAssignments,
  changeEventStatus,
  createEvent,
  getEvent,
  getEventStats,
  listAssignments,
  listEvents,
  removeAssignment,
  updateEvent,
} from "./events.service";
import { listEventsQuerySchema } from "./events.schemas";

function requireUser(req: Request) {
  if (!req.user) {
    throw new AppError(401, "UNAUTHORIZED", "Authentification requise.");
  }
  return req.user;
}

export const listEventsController: RequestHandler = asyncHandler(
  async (req, res) => {
    const data = await listEvents(
      requireUser(req),
      listEventsQuerySchema.parse(req.query),
    );
    res.status(200).json({ data });
  },
);

export const createEventController: RequestHandler = asyncHandler(
  async (req, res) => {
    const data = await createEvent(req.body, requireUser(req).id);
    res.status(201).json({ data });
  },
);

export const getEventController: RequestHandler = asyncHandler(
  async (req, res) => {
    const data = await getEvent(requireUser(req), req.params.id);
    res.status(200).json({ data });
  },
);

export const updateEventController: RequestHandler = asyncHandler(
  async (req, res) => {
    const data = await updateEvent(req.params.id, req.body);
    res.status(200).json({ data });
  },
);

export const changeEventStatusController: RequestHandler = asyncHandler(
  async (req, res) => {
    const data = await changeEventStatus(req.params.id, req.body.status);
    res.status(200).json({ data });
  },
);

export const listAssignmentsController: RequestHandler = asyncHandler(
  async (req, res) => {
    const data = await listAssignments(req.params.id);
    res.status(200).json({ data });
  },
);

export const addAssignmentsController: RequestHandler = asyncHandler(
  async (req, res) => {
    const data = await addAssignments(
      req.params.id,
      req.body.userIds,
      requireUser(req).id,
    );
    res.status(200).json({ data });
  },
);

export const removeAssignmentController: RequestHandler = asyncHandler(
  async (req, res) => {
    await removeAssignment(req.params.id, req.params.userId);
    res.status(204).end();
  },
);

export const eventStatsController: RequestHandler = asyncHandler(
  async (req, res) => {
    const data = await getEventStats(req.params.id);
    res.status(200).json({ data });
  },
);

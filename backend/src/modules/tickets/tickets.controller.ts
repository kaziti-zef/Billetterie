import type { Request, RequestHandler } from "express";
import { AppError } from "../../lib/errors";
import { asyncHandler } from "../../middlewares/asyncHandler";
import {
  cancelTicket,
  createTicket,
  getTicket,
  getTicketScans,
  listTickets,
  regenerateTicketQr,
  updateTicket,
} from "./tickets.service";
import { listTicketsQuerySchema } from "./tickets.schemas";

function requireUser(req: Request) {
  if (!req.user) {
    throw new AppError(401, "UNAUTHORIZED", "Authentification requise.");
  }
  return req.user;
}

export const createTicketController: RequestHandler = asyncHandler(
  async (req, res) => {
    const data = await createTicket(
      requireUser(req),
      req.params.eventId,
      req.body,
    );
    res.status(201).json({ data });
  },
);

export const listTicketsController: RequestHandler = asyncHandler(
  async (req, res) => {
    const result = await listTickets(
      requireUser(req),
      req.params.eventId,
      listTicketsQuerySchema.parse(req.query),
    );
    res.status(200).json(result);
  },
);

export const getTicketController: RequestHandler = asyncHandler(
  async (req, res) => {
    const data = await getTicket(requireUser(req), req.params.id);
    res.status(200).json({ data });
  },
);

export const getTicketScansController: RequestHandler = asyncHandler(
  async (req, res) => {
    const data = await getTicketScans(requireUser(req), req.params.id);
    res.status(200).json({ data });
  },
);

export const cancelTicketController: RequestHandler = asyncHandler(
  async (req, res) => {
    const data = await cancelTicket(
      requireUser(req),
      req.params.id,
      req.body.reason,
    );
    res.status(200).json({ data });
  },
);

export const updateTicketController: RequestHandler = asyncHandler(
  async (req, res) => {
    const data = await updateTicket(requireUser(req), req.params.id, req.body);
    res.status(200).json({ data });
  },
);

export const regenerateTicketQrController: RequestHandler = asyncHandler(
  async (req, res) => {
    await regenerateTicketQr(req.params.id);
    const data = await getTicket(requireUser(req), req.params.id);
    res.status(200).json({ data });
  },
);

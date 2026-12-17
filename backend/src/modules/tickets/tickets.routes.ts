import { Router } from "express";
import { requireRole } from "../../middlewares/requireRole";
import {
  validateBody,
  validateParams,
  validateQuery,
} from "../../middlewares/validate";
import {
  cancelTicketController,
  createTicketController,
  getTicketController,
  getTicketScansController,
  listTicketsController,
  regenerateTicketQrController,
  updateTicketController,
} from "./tickets.controller";
import {
  cancelTicketSchema,
  createTicketSchema,
  eventTicketsParamsSchema,
  listTicketsQuerySchema,
  ticketIdParamsSchema,
  updateTicketSchema,
} from "./tickets.schemas";

export const eventTicketsRouter = Router({ mergeParams: true });

eventTicketsRouter.use(requireRole("SUPER_ADMIN", "GESTIONNAIRE"));
eventTicketsRouter.use(validateParams(eventTicketsParamsSchema));
eventTicketsRouter.post(
  "/",
  validateBody(createTicketSchema),
  createTicketController,
);
eventTicketsRouter.get(
  "/",
  validateQuery(listTicketsQuerySchema),
  listTicketsController,
);

export const ticketsRouter = Router();

ticketsRouter.get(
  "/:id",
  requireRole("SUPER_ADMIN", "GESTIONNAIRE"),
  validateParams(ticketIdParamsSchema),
  getTicketController,
);
ticketsRouter.get(
  "/:id/scans",
  requireRole("SUPER_ADMIN", "GESTIONNAIRE"),
  validateParams(ticketIdParamsSchema),
  getTicketScansController,
);
ticketsRouter.patch(
  "/:id",
  requireRole("SUPER_ADMIN", "GESTIONNAIRE"),
  validateParams(ticketIdParamsSchema),
  validateBody(updateTicketSchema),
  updateTicketController,
);
ticketsRouter.post(
  "/:id/cancel",
  requireRole("SUPER_ADMIN", "GESTIONNAIRE"),
  validateParams(ticketIdParamsSchema),
  validateBody(cancelTicketSchema),
  cancelTicketController,
);
ticketsRouter.post(
  "/:id/regenerate-qr",
  requireRole("SUPER_ADMIN"),
  validateParams(ticketIdParamsSchema),
  regenerateTicketQrController,
);

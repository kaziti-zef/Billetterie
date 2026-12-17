import type { Role } from "@prisma/client";
import type { AuthenticatedUser } from "../types/express";
import { AppError } from "./errors";
import { prisma } from "./prisma";

export async function assertEventAccess(
  user: Pick<AuthenticatedUser, "id" | "role">,
  eventId: string,
) {
  const event = await prisma.event.findFirst({
    where: {
      id: eventId,
      ...(user.role === "SUPER_ADMIN"
        ? {}
        : { assignments: { some: { userId: user.id } } }),
    },
  });

  if (!event) {
    throw new AppError(404, "NOT_FOUND", "Événement introuvable.");
  }

  return event;
}

export async function assertTicketAccess(
  user: Pick<AuthenticatedUser, "id" | "role">,
  ticketId: string,
) {
  const ticket = await prisma.ticket.findFirst({
    where: {
      id: ticketId,
      ...(user.role === "SUPER_ADMIN"
        ? {}
        : {
            createdById: user.id,
            event: { assignments: { some: { userId: user.id } } },
          }),
    },
  });

  if (!ticket) {
    throw new AppError(404, "NOT_FOUND", "Billet introuvable.");
  }

  return ticket;
}

export function isEventAssignmentRole(role: Role): boolean {
  return role === "GESTIONNAIRE" || role === "AGENT";
}

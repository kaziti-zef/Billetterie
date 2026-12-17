import { Prisma, type Role } from "@prisma/client";
import type { AuthenticatedUser } from "../../types/express";
import { assertEventAccess, assertTicketAccess } from "../../lib/access";
import { AppError } from "../../lib/errors";
import { normalizePhone } from "../../lib/phone";
import { prisma } from "../../lib/prisma";
import {
  generateQrToken,
  generateTicketReference,
  qrPayload,
} from "../../lib/token";
import type {
  CreateTicketInput,
  ListTicketsQuery,
  UpdateTicketInput,
} from "./tickets.schemas";

const ticketInclude = {
  event: { select: { id: true, name: true, startsAt: true, location: true } },
  createdBy: { select: { id: true, firstName: true, lastName: true } },
  scans: {
    orderBy: { scannedAt: "desc" },
    take: 1,
    select: { scannedAt: true, gate: true, result: true, decision: true },
  },
  _count: { select: { scans: true } },
} satisfies Prisma.TicketInclude;

type TicketWithRelations = Prisma.TicketGetPayload<{
  include: typeof ticketInclude;
}>;

function isPrismaErrorCode(error: unknown, code: string): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError && error.code === code
  );
}

function normalizePersonKey(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("fr");
}

async function addTicketStats(
  tickets: TicketWithRelations[],
  includeQrPayload: boolean,
) {
  const ticketIds = tickets.map((ticket) => ticket.id);
  const entryCounts =
    ticketIds.length > 0
      ? await prisma.scan.groupBy({
          by: ["ticketId"],
          where: { ticketId: { in: ticketIds }, decision: "ACCEPTE" },
          _count: { id: true },
        })
      : [];
  const entryCountByTicket = new Map(
    entryCounts.map((entry) => [entry.ticketId, entry._count.id]),
  );

  return tickets.map((ticket) => {
    const lastScan = ticket.scans[0];
    return {
      id: ticket.id,
      reference: ticket.reference,
      firstName: ticket.firstName,
      lastName: ticket.lastName,
      phone: ticket.phone,
      status: ticket.status,
      createdAt: ticket.createdAt,
      createdBy: {
        id: ticket.createdBy.id,
        name: `${ticket.createdBy.firstName} ${ticket.createdBy.lastName}`,
      },
      cancelledAt: ticket.cancelledAt,
      cancelReason: ticket.cancelReason,
      scanCount: ticket._count.scans,
      entryCount: entryCountByTicket.get(ticket.id) ?? 0,
      lastScan: lastScan
        ? {
            at: lastScan.scannedAt,
            gate: lastScan.gate,
            result: lastScan.result,
            decision: lastScan.decision,
          }
        : null,
      event: ticket.event,
      ...(includeQrPayload ? { qrPayload: qrPayload(ticket.qrToken) } : {}),
    };
  });
}

export async function createTicket(
  user: Pick<AuthenticatedUser, "id" | "role">,
  eventId: string,
  input: CreateTicketInput,
) {
  const event = await assertEventAccess(user, eventId);
  if (user.role !== "SUPER_ADMIN" && user.role !== "GESTIONNAIRE") {
    throw new AppError(403, "FORBIDDEN", "Action non autorisée.");
  }
  if (event.status !== "OUVERT") {
    throw new AppError(
      422,
      "EVENT_NOT_OPEN",
      "Les billets ne peuvent être créés que pour un événement ouvert.",
    );
  }

  const normalizedPhone = normalizePhone(input.phone);

  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      const ticket = await prisma.$transaction(
        async (transaction) => {
          if (!input.force) {
            const candidates = await transaction.ticket.findMany({
              where: { eventId, status: "VALIDE", phone: normalizedPhone },
              select: {
                firstName: true,
                lastName: true,
                createdById: true,
                reference: true,
              },
            });
            const duplicate = candidates.find(
              (candidate) =>
                normalizePersonKey(candidate.firstName) ===
                  normalizePersonKey(input.firstName) &&
                normalizePersonKey(candidate.lastName) ===
                  normalizePersonKey(input.lastName),
            );

            if (duplicate) {
              const otherCreator =
                user.role === "GESTIONNAIRE" &&
                duplicate.createdById !== user.id;
              throw new AppError(
                409,
                "DUPLICATE_TICKET",
                "Un billet similaire existe déjà.",
                {
                  existingReference: otherCreator ? null : duplicate.reference,
                  otherCreator,
                },
              );
            }
          }

          return transaction.ticket.create({
            data: {
              eventId,
              reference: generateTicketReference(),
              qrToken: generateQrToken(),
              firstName: input.firstName,
              lastName: input.lastName,
              phone: normalizedPhone,
              createdById: user.id,
            },
            include: ticketInclude,
          });
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
      return (await addTicketStats([ticket], true))[0];
    } catch (error) {
      if (
        error instanceof AppError ||
        (!isPrismaErrorCode(error, "P2002") &&
          !isPrismaErrorCode(error, "P2034")) ||
        attempt === 4
      ) {
        throw error;
      }
    }
  }

  throw new AppError(
    500,
    "INTERNAL_ERROR",
    "Impossible de générer une référence unique.",
  );
}

export async function listTickets(
  user: Pick<AuthenticatedUser, "id" | "role">,
  eventId: string,
  query: ListTicketsQuery,
) {
  await assertEventAccess(user, eventId);

  const where: Prisma.TicketWhereInput = {
    eventId,
    ...(user.role === "GESTIONNAIRE" ? { createdById: user.id } : {}),
    ...(query.status ? { status: query.status } : {}),
    ...(query.entered === true
      ? { scans: { some: { decision: "ACCEPTE" } } }
      : query.entered === false
        ? { scans: { none: { decision: "ACCEPTE" } } }
        : {}),
    ...(query.search
      ? {
          OR: [
            { firstName: { contains: query.search, mode: "insensitive" } },
            { lastName: { contains: query.search, mode: "insensitive" } },
            { phone: { contains: query.search } },
            { reference: { contains: query.search, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [tickets, total] = await prisma.$transaction([
    prisma.ticket.findMany({
      where,
      include: ticketInclude,
      orderBy: { createdAt: "desc" },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
    prisma.ticket.count({ where }),
  ]);
  const data = await addTicketStats(tickets, false);

  return {
    data,
    pagination: { page: query.page, pageSize: query.pageSize, total },
  };
}

export async function getTicket(
  user: Pick<AuthenticatedUser, "id" | "role">,
  ticketId: string,
) {
  await assertTicketAccess(user, ticketId);
  const ticket = await prisma.ticket.findUniqueOrThrow({
    where: { id: ticketId },
    include: ticketInclude,
  });
  return (await addTicketStats([ticket], true))[0];
}

export async function getTicketScans(
  user: Pick<AuthenticatedUser, "id" | "role">,
  ticketId: string,
) {
  await assertTicketAccess(user, ticketId);

  return prisma.scan
    .findMany({
      where: { ticketId },
      select: {
        id: true,
        scannedAt: true,
        gate: true,
        result: true,
        decision: true,
        decisionNote: true,
        scannedBy: { select: { firstName: true, lastName: true } },
      },
      orderBy: { scannedAt: "desc" },
    })
    .then((scans) =>
      scans.map((scan) => ({
        id: scan.id,
        at: scan.scannedAt,
        gate: scan.gate,
        result: scan.result,
        decision: scan.decision,
        note: scan.decisionNote,
        agentName: `${scan.scannedBy.firstName} ${scan.scannedBy.lastName}`,
      })),
    );
}

async function getVisibleTicket(
  user: Pick<AuthenticatedUser, "id" | "role">,
  ticketId: string,
) {
  await assertTicketAccess(user, ticketId);
  const ticket = await prisma.ticket.findUnique({
    where: { id: ticketId },
    select: { id: true, eventId: true, status: true },
  });
  if (!ticket) {
    throw new AppError(404, "NOT_FOUND", "Billet introuvable.");
  }
  return ticket;
}

async function assertTicketCanChange(
  ticketId: string,
  eventId: string,
  status: string,
) {
  if (status === "ANNULE") {
    throw new AppError(422, "TICKET_CANCELLED", "Ce billet est déjà annulé.");
  }
  const event = await prisma.event.findUnique({
    where: { id: eventId },
    select: { status: true },
  });
  if (event?.status === "CLOTURE") {
    throw new AppError(
      422,
      "EVENT_NOT_OPEN",
      "Un billet ne peut pas être modifié après clôture.",
    );
  }
}

export async function cancelTicket(
  user: Pick<AuthenticatedUser, "id" | "role">,
  ticketId: string,
  reason: string,
) {
  const ticket = await getVisibleTicket(user, ticketId);
  await assertTicketCanChange(ticketId, ticket.eventId, ticket.status);

  await prisma.ticket.update({
    where: { id: ticketId },
    data: {
      status: "ANNULE",
      cancelledAt: new Date(),
      cancelledById: user.id,
      cancelReason: reason,
    },
  });
  return getTicket(user, ticketId);
}

export async function updateTicket(
  user: Pick<AuthenticatedUser, "id" | "role">,
  ticketId: string,
  input: UpdateTicketInput,
) {
  const ticket = await getVisibleTicket(user, ticketId);
  await assertTicketCanChange(ticketId, ticket.eventId, ticket.status);
  const data = {
    ...input,
    ...(input.phone === undefined
      ? {}
      : { phone: normalizePhone(input.phone) }),
  };
  await prisma.ticket.update({ where: { id: ticketId }, data });
  return getTicket(user, ticketId);
}

export async function regenerateTicketQr(ticketId: string) {
  const ticket = await prisma.ticket.findUnique({
    where: { id: ticketId },
    select: { id: true },
  });
  if (!ticket) {
    throw new AppError(404, "NOT_FOUND", "Billet introuvable.");
  }

  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      await prisma.ticket.update({
        where: { id: ticketId },
        data: { qrToken: generateQrToken() },
      });
      return;
    } catch (error) {
      if (!isPrismaErrorCode(error, "P2002") || attempt === 4) {
        throw error;
      }
    }
  }
}

export function canManageTickets(role: Role): boolean {
  return role === "SUPER_ADMIN" || role === "GESTIONNAIRE";
}

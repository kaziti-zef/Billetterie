import { Prisma, type EventStatus, type Role } from "@prisma/client";
import type { AuthenticatedUser } from "../../types/express";
import { assertEventAccess, isEventAssignmentRole } from "../../lib/access";
import { AppError } from "../../lib/errors";
import { prisma } from "../../lib/prisma";
import type {
  CreateEventInput,
  ListEventsQuery,
  UpdateEventInput,
} from "./events.schemas";

const eventSelection = {
  id: true,
  name: true,
  location: true,
  startsAt: true,
  endsAt: true,
  status: true,
  duplicateWindowMinutes: true,
  maxEntriesPerTicket: true,
  createdAt: true,
  updatedAt: true,
  // Un événement « a un template » dès qu'une de ses classes en a un.
  templates: { select: { id: true }, take: 1 },
} satisfies Prisma.EventSelect;

export async function listEvents(
  user: Pick<AuthenticatedUser, "id" | "role">,
  query: ListEventsQuery,
) {
  const where: Prisma.EventWhereInput = {
    ...(query.status ? { status: query.status } : {}),
    ...(user.role === "SUPER_ADMIN"
      ? {}
      : { assignments: { some: { userId: user.id } } }),
  };

  const events = await prisma.event.findMany({
    where,
    select: eventSelection,
    orderBy: [{ startsAt: "desc" }, { createdAt: "desc" }],
  });

  const ticketCounts =
    user.role === "GESTIONNAIRE" && events.length > 0
      ? await prisma.ticket.groupBy({
          by: ["eventId"],
          where: {
            eventId: { in: events.map((event) => event.id) },
            createdById: user.id,
          },
          _count: { id: true },
        })
      : [];
  const ticketCountByEvent = new Map(
    ticketCounts.map((count) => [count.eventId, count._count.id]),
  );

  return events.map((event) => {
    const { templates, ...eventData } = event;
    return {
      ...eventData,
      hasTemplate: templates.length > 0,
      ...(user.role === "GESTIONNAIRE"
        ? { myTicketCount: ticketCountByEvent.get(event.id) ?? 0 }
        : {}),
    };
  });
}

export async function createEvent(
  input: CreateEventInput,
  createdById: string,
) {
  const event = await prisma.event.create({
    data: {
      ...input,
      status: "BROUILLON",
      createdById,
      // Chaque événement démarre avec une classe « Standard » ; l'admin la renomme ou en ajoute d'autres.
      categories: { create: { name: "Standard", price: 0, seats: 1, position: 0 } },
    },
    select: eventSelection,
  });

  const { templates, ...data } = event;
  return { ...data, hasTemplate: templates.length > 0 };
}

export async function getEvent(
  user: Pick<AuthenticatedUser, "id" | "role">,
  eventId: string,
) {
  await assertEventAccess(user, eventId);
  const event = await prisma.event.findUniqueOrThrow({
    where: { id: eventId },
    select: eventSelection,
  });
  const { templates, ...data } = event;
  return { ...data, hasTemplate: templates.length > 0 };
}

export async function updateEvent(eventId: string, input: UpdateEventInput) {
  const current = await prisma.event.findUnique({
    where: { id: eventId },
    select: { id: true, startsAt: true, endsAt: true },
  });

  if (!current) {
    throw new AppError(404, "NOT_FOUND", "Événement introuvable.");
  }

  const startsAt = input.startsAt ?? current.startsAt;
  const endsAt = input.endsAt === undefined ? current.endsAt : input.endsAt;
  if (endsAt && endsAt <= startsAt) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      "La date de fin doit être postérieure à la date de début.",
    );
  }

  const event = await prisma.event.update({
    where: { id: eventId },
    data: input,
    select: eventSelection,
  });
  const { templates, ...data } = event;
  return { ...data, hasTemplate: templates.length > 0 };
}

const allowedTransitions: Record<EventStatus, EventStatus[]> = {
  BROUILLON: ["OUVERT"],
  OUVERT: ["CLOTURE"],
  CLOTURE: ["OUVERT"],
};

export async function changeEventStatus(eventId: string, status: EventStatus) {
  const event = await prisma.event.findUnique({
    where: { id: eventId },
    select: { status: true },
  });

  if (!event) {
    throw new AppError(404, "NOT_FOUND", "Événement introuvable.");
  }

  if (!allowedTransitions[event.status].includes(status)) {
    throw new AppError(
      422,
      "INVALID_STATUS_TRANSITION",
      `Transition de ${event.status} vers ${status} interdite.`,
    );
  }

  const updated = await prisma.event.update({
    where: { id: eventId },
    data: { status },
    select: eventSelection,
  });
  const { templates, ...data } = updated;
  return { ...data, hasTemplate: templates.length > 0 };
}

export async function listAssignments(eventId: string) {
  const event = await prisma.event.findUnique({
    where: { id: eventId },
    select: { id: true },
  });
  if (!event) {
    throw new AppError(404, "NOT_FOUND", "Événement introuvable.");
  }

  return prisma.eventAssignment.findMany({
    where: { eventId },
    select: {
      assignedAt: true,
      user: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          role: true,
        },
      },
    },
    orderBy: { assignedAt: "asc" },
  });
}

export async function addAssignments(
  eventId: string,
  userIds: string[],
  assignedById: string,
) {
  const uniqueUserIds = [...new Set(userIds)];
  await prisma.$transaction(async (transaction) => {
    const event = await transaction.event.findUnique({
      where: { id: eventId },
      select: { id: true },
    });
    if (!event) {
      throw new AppError(404, "NOT_FOUND", "Événement introuvable.");
    }

    if (uniqueUserIds.length === 0) {
      return;
    }

    const users = await transaction.user.findMany({
      where: { id: { in: uniqueUserIds } },
      select: { id: true, role: true, isActive: true },
    });

    if (
      users.length !== uniqueUserIds.length ||
      users.some((user) => !user.isActive || !isEventAssignmentRole(user.role))
    ) {
      throw new AppError(
        422,
        "INVALID_ASSIGNMENT",
        "Seuls les comptes GESTIONNAIRE ou AGENT actifs peuvent être affectés.",
      );
    }

    await transaction.eventAssignment.createMany({
      data: uniqueUserIds.map((userId) => ({ eventId, userId, assignedById })),
      skipDuplicates: true,
    });
  });

  return listAssignments(eventId);
}

export async function removeAssignment(eventId: string, userId: string) {
  const assignment = await prisma.eventAssignment.findUnique({
    where: { eventId_userId: { eventId, userId } },
    select: { id: true },
  });

  if (!assignment) {
    throw new AppError(404, "NOT_FOUND", "Affectation introuvable.");
  }

  await prisma.eventAssignment.delete({ where: { id: assignment.id } });
}

export async function getEventStats(eventId: string) {
  const event = await prisma.event.findUnique({
    where: { id: eventId },
    select: { id: true },
  });
  if (!event) {
    throw new AppError(404, "NOT_FOUND", "Événement introuvable.");
  }

  const [
    ticketsValid,
    ticketsCancelled,
    acceptedEntries,
    totalScans,
    refusedScans,
    suspiciousScans,
    unknownScans,
    attendees,
    ticketsByCreatorGroups,
    scansByAgentGroups,
    categories,
  ] = await Promise.all([
    prisma.ticket.count({ where: { eventId, status: "VALIDE" } }),
    prisma.ticket.count({ where: { eventId, status: "ANNULE" } }),
    prisma.scan.count({ where: { eventId, decision: "ACCEPTE" } }),
    prisma.scan.count({ where: { eventId } }),
    prisma.scan.count({ where: { eventId, decision: "REFUSE" } }),
    prisma.scan.count({ where: { eventId, result: "DOUBLON_SUSPECT" } }),
    prisma.scan.count({ where: { eventId, result: "INCONNU" } }),
    prisma.scan.groupBy({
      by: ["ticketId"],
      where: { eventId, ticketId: { not: null }, decision: "ACCEPTE" },
    }),
    prisma.ticket.groupBy({
      by: ["createdById"],
      where: { eventId },
      _count: { id: true },
    }),
    prisma.scan.groupBy({
      by: ["scannedById"],
      where: { eventId },
      _count: { id: true },
    }),
    prisma.ticketCategory.findMany({
      where: { eventId },
      select: { id: true, name: true, price: true, seats: true },
      orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    }),
  ]);

  // Par classe : billets valides, recette (prix figé de chaque billet valide), personnes venues.
  const enteredTicketIds = attendees.map((group) => group.ticketId).filter((id): id is string => id !== null);
  const [validByCategory, enteredByCategory] = await Promise.all([
    prisma.ticket.groupBy({
      by: ["categoryId"],
      where: { eventId, status: "VALIDE" },
      _count: { id: true },
      _sum: { price: true },
    }),
    enteredTicketIds.length
      ? prisma.ticket.groupBy({ by: ["categoryId"], where: { id: { in: enteredTicketIds } }, _count: { id: true } })
      : Promise.resolve([]),
  ]);
  const byCategory = categories.map((category) => {
    const valid = validByCategory.find((group) => group.categoryId === category.id);
    const entered = enteredByCategory.find((group) => group.categoryId === category.id);
    return {
      categoryId: category.id,
      name: category.name,
      price: category.price,
      seats: category.seats,
      ticketsValid: valid?._count.id ?? 0,
      revenue: valid?._sum.price ?? 0,
      // Un billet couple entré compte pour deux personnes.
      attendees: (entered?._count.id ?? 0) * category.seats,
    };
  });

  const userIds = [
    ...new Set([
      ...ticketsByCreatorGroups.map((group) => group.createdById),
      ...scansByAgentGroups.map((group) => group.scannedById),
    ]),
  ];
  const users = await prisma.user.findMany({
    where: { id: { in: userIds } },
    select: { id: true, firstName: true, lastName: true },
  });
  const userNames = new Map(
    users.map((user) => [user.id, `${user.firstName} ${user.lastName}`]),
  );

  return {
    ticketsValid,
    ticketsCancelled,
    // Personnes venues (un billet couple entré = 2 personnes) ; ticketsEntered = billets distincts entrés.
    attendees: byCategory.reduce((total, category) => total + category.attendees, 0),
    ticketsEntered: attendees.length,
    revenue: byCategory.reduce((total, category) => total + category.revenue, 0),
    byCategory,
    acceptedEntries,
    totalScans,
    refusedScans,
    suspiciousScans,
    unknownScans,
    ticketsByCreator: ticketsByCreatorGroups.map((group) => ({
      userId: group.createdById,
      name: userNames.get(group.createdById) ?? "",
      count: group._count.id,
    })),
    scansByAgent: scansByAgentGroups.map((group) => ({
      userId: group.scannedById,
      name: userNames.get(group.scannedById) ?? "",
      count: group._count.id,
    })),
  };
}

export function isEventAdmin(role: Role): boolean {
  return role === "SUPER_ADMIN";
}

import { Prisma, type ScanDecision, type ScanResult } from "@prisma/client";
import type { AuthenticatedUser } from "../../types/express";
import { assertEventAccess } from "../../lib/access";
import { AppError } from "../../lib/errors";
import { env } from "../../config/env";
import { prisma } from "../../lib/prisma";
import { normalizeTicketReference } from "../../lib/token";
import { calculateScanResult } from "./scanPolicy";
import type {
  ListScansQuery,
  ScanByReferenceInput,
  ScanDecisionInput,
  ScanInput,
} from "./scans.schemas";

const FORBIDDEN_ACCEPT_RESULTS: ScanResult[] = [
  "INCONNU",
  "ANNULE",
  "AUTRE_EVENEMENT",
  "EVENEMENT_FERME",
];

function agentName(firstName: string, lastName: string): string {
  const initial = Array.from(lastName.trim())[0] ?? "";
  return `${firstName} ${initial ? `${initial}.` : ""}`.trim();
}

function formatTime(date: Date): string {
  return new Intl.DateTimeFormat("fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: env.APP_TIMEZONE,
  }).format(date);
}

function buildVerdict(
  result: ScanResult,
  reason: string | null,
  context: {
    scanCount: number;
    entryCount: number;
    lastScan: {
      scannedAt: Date;
      gate: string | null;
    } | null;
    minutesSinceLastScan: number | null;
    maxEntriesPerTicket: number | null;
  },
) {
  switch (result) {
    case "PREMIERE_ENTREE":
      return {
        verdict: "GREEN",
        message: "Première entrée. Vérifiez la pièce d'identité.",
        allowedDecisions: ["ACCEPTE", "REFUSE"],
        noteRequiredForAccept: false,
      };
    case "REENTREE":
      return {
        verdict: "ORANGE",
        message: `Déjà scanné ${context.scanCount} fois. Dernier scan à ${formatTime(context.lastScan!.scannedAt)}${context.lastScan!.gate ? ` (porte ${context.lastScan!.gate})` : ""}. Vérifiez bien l'identité.`,
        allowedDecisions: ["ACCEPTE", "REFUSE"],
        noteRequiredForAccept: false,
      };
    case "DOUBLON_SUSPECT":
      if (reason === "MAX_ENTREES_ATTEINT") {
        return {
          verdict: "RED",
          message: `Nombre maximum d'entrées atteint (${context.maxEntriesPerTicket}).`,
          allowedDecisions: ["ACCEPTE", "REFUSE"],
          noteRequiredForAccept: true,
        };
      }
      return {
        verdict: "RED",
        message: `Scanné il y a ${context.minutesSinceLastScan ?? 0} min${context.lastScan?.gate ? ` (porte ${context.lastScan.gate})` : ""} : fraude probable.`,
        allowedDecisions: ["ACCEPTE", "REFUSE"],
        noteRequiredForAccept: true,
      };
    case "ANNULE":
      return {
        verdict: "RED",
        message: "Billet annulé.",
        allowedDecisions: ["REFUSE"],
        noteRequiredForAccept: false,
      };
    case "AUTRE_EVENEMENT":
      return {
        verdict: "RED",
        message: "Billet d'un autre événement.",
        allowedDecisions: ["REFUSE"],
        noteRequiredForAccept: false,
      };
    case "EVENEMENT_FERME":
      return {
        verdict: "RED",
        message: "Événement non ouvert ou clôturé.",
        allowedDecisions: ["REFUSE"],
        noteRequiredForAccept: false,
      };
    case "INCONNU":
      return {
        verdict: "RED",
        message: "Billet inconnu (faux ou illisible).",
        allowedDecisions: ["REFUSE"],
        noteRequiredForAccept: false,
      };
  }
}

interface ScanPayload {
  scanId: string;
  result: ScanResult;
  reason: string | null;
  verdict: string;
  message: string;
  allowedDecisions: string[];
  noteRequiredForAccept: boolean;
  decision: ScanDecision | null;
  ticket: {
    reference: string;
    firstName: string;
    lastName: string;
    /** Deuxième personne d'un billet couple, sinon null. */
    secondFirstName: string | null;
    secondLastName: string | null;
    status: string;
    category: { id: string; name: string; seats: number };
  } | null;
  history: {
    scanCount: number;
    entryCount: number;
    lastScan: {
      at: Date;
      gate: string | null;
      agentName: string;
      result: ScanResult;
      decision: ScanDecision | null;
    } | null;
    minutesSinceLastScan: number | null;
  } | null;
}

async function createScan(
  user: Pick<AuthenticatedUser, "id" | "role">,
  eventId: string,
  rawToken: string,
  gate: string | undefined,
  qrToken: string | null,
  referencedTicketId: string | null,
): Promise<ScanPayload> {
  const event = await assertEventAccess(user, eventId);
  const truncatedRawToken = rawToken.slice(0, 200);

  return prisma.$transaction(async (transaction) => {
    let now = new Date();
    const foundTicket = qrToken
      ? await transaction.ticket.findUnique({
          where: { qrToken },
          select: { id: true },
        })
      : referencedTicketId
        ? { id: referencedTicketId }
        : null;

    let ticket = null;
    if (foundTicket) {
      await transaction.$queryRaw`
        SELECT "id" FROM "tickets" WHERE "id" = ${foundTicket.id}::uuid FOR UPDATE
      `;
      now = new Date();
      ticket = await transaction.ticket.findUnique({
        where: { id: foundTicket.id },
        select: {
          id: true,
          eventId: true,
          status: true,
          reference: true,
          qrToken: true,
          firstName: true,
          lastName: true,
          secondFirstName: true,
          secondLastName: true,
          category: { select: { id: true, name: true, seats: true } },
        },
      });

      if (qrToken && ticket?.qrToken !== qrToken) {
        ticket = null;
      }
    }

    let result: ScanResult;
    let reason: string | null = null;
    let scanCount = 0;
    let entryCount = 0;
    let lastScan: {
      scannedAt: Date;
      gate: string | null;
      result: ScanResult;
      decision: ScanDecision | null;
      scannedBy: { firstName: string; lastName: string };
    } | null = null;
    let minutesSinceLastScan: number | null = null;
    let acceptedScans = 0;
    let currentEvent = null;

    if (ticket && ticket.eventId === eventId) {
      currentEvent = await transaction.event.findUnique({
        where: { id: eventId },
        select: {
          status: true,
          duplicateWindowMinutes: true,
          maxEntriesPerTicket: true,
        },
      });
      const [acceptedCount, previousScan, totalScans] = await Promise.all([
        transaction.scan.count({
          where: { ticketId: ticket.id, decision: "ACCEPTE" },
        }),
        transaction.scan.findFirst({
          where: { ticketId: ticket.id },
          orderBy: { scannedAt: "desc" },
          select: {
            scannedAt: true,
            gate: true,
            result: true,
            decision: true,
            scannedBy: { select: { firstName: true, lastName: true } },
          },
        }),
        transaction.scan.count({ where: { ticketId: ticket.id } }),
      ]);
      acceptedScans = acceptedCount;
      scanCount = totalScans;
      entryCount = acceptedCount;
      lastScan = previousScan;

      if (previousScan) {
        minutesSinceLastScan = Math.floor(
          (now.getTime() - previousScan.scannedAt.getTime()) / 60_000,
        );
      }
    }

    const policy = calculateScanResult({
      payloadValid: Boolean(qrToken || referencedTicketId),
      ticketFound: ticket !== null,
      ticketEventId: ticket?.eventId ?? null,
      eventId,
      eventStatus: currentEvent?.status ?? event.status,
      ticketStatus: ticket?.status ?? null,
      acceptedScanCount: acceptedScans,
      lastScannedAt: lastScan?.scannedAt ?? null,
      now,
      duplicateWindowMinutes:
        currentEvent?.duplicateWindowMinutes ?? event.duplicateWindowMinutes,
      maxEntriesPerTicket: currentEvent
        ? currentEvent.maxEntriesPerTicket
        : event.maxEntriesPerTicket,
    });
    result = policy.result;
    reason = policy.reason;

    const baseVerdict = buildVerdict(result, reason, {
      scanCount,
      entryCount,
      lastScan,
      minutesSinceLastScan,
      maxEntriesPerTicket:
        currentEvent?.maxEntriesPerTicket ?? event.maxEntriesPerTicket,
    });
    // Billet couple : un seul QR pour deux personnes, l'agent contrôle les deux pièces d'identité.
    const couple = ticket !== null && ticket.eventId === eventId && ticket.category.seats === 2;
    const verdict =
      couple && baseVerdict.allowedDecisions.includes("ACCEPTE")
        ? { ...baseVerdict, message: `${baseVerdict.message} Billet couple : vérifiez les deux pièces d'identité.` }
        : baseVerdict;
    const automaticallyRefused = FORBIDDEN_ACCEPT_RESULTS.includes(result);
    const scan = await transaction.scan.create({
      data: {
        eventId,
        ticketId: ticket?.id ?? null,
        rawToken: truncatedRawToken,
        result,
        decision: automaticallyRefused ? "REFUSE" : null,
        decidedAt: automaticallyRefused ? now : null,
        gate: gate ?? null,
        scannedById: user.id,
        scannedAt: now,
      },
    });

    return {
      scanId: scan.id,
      result,
      reason,
      ...verdict,
      decision: scan.decision,
      ticket:
        ticket && ticket.eventId === eventId
          ? {
              reference: ticket.reference,
              firstName: ticket.firstName,
              lastName: ticket.lastName,
              secondFirstName: ticket.secondFirstName,
              secondLastName: ticket.secondLastName,
              status: ticket.status,
              category: ticket.category,
            }
          : null,
      history:
        ticket && ticket.eventId === eventId
          ? {
              scanCount,
              entryCount,
              lastScan: lastScan
                ? {
                    at: lastScan.scannedAt,
                    gate: lastScan.gate,
                    agentName: agentName(
                      lastScan.scannedBy.firstName,
                      lastScan.scannedBy.lastName,
                    ),
                    result: lastScan.result,
                    decision: lastScan.decision,
                  }
                : null,
              minutesSinceLastScan,
            }
          : null,
    };
  });
}

export async function scanQr(
  user: Pick<AuthenticatedUser, "id" | "role">,
  input: ScanInput,
): Promise<ScanPayload> {
  const validPrefix = input.rawToken.startsWith("BLT1:");
  const qrToken = validPrefix ? input.rawToken.slice(5) : null;
  return createScan(
    user,
    input.eventId,
    input.rawToken,
    input.gate,
    qrToken,
    null,
  );
}

export async function scanByReference(
  user: Pick<AuthenticatedUser, "id" | "role">,
  input: ScanByReferenceInput,
): Promise<ScanPayload> {
  const canonical = normalizeTicketReference(input.reference);
  const normalizedReference = /^BLT[A-Z0-9]{8}$/.test(canonical)
    ? `BLT-${canonical.slice(3, 7)}-${canonical.slice(7)}`
    : "";
  const ticket = normalizedReference
    ? await prisma.ticket.findUnique({
        where: { reference: normalizedReference },
        select: { id: true },
      })
    : null;

  return createScan(
    user,
    input.eventId,
    input.reference,
    input.gate,
    null,
    ticket?.id ?? null,
  );
}

export async function decideScan(
  user: Pick<AuthenticatedUser, "id" | "role">,
  scanId: string,
  input: ScanDecisionInput,
) {
  const scan = await prisma.scan.findUnique({
    where: { id: scanId },
    select: {
      id: true,
      eventId: true,
      scannedById: true,
      result: true,
      decision: true,
      scannedAt: true,
    },
  });

  if (!scan) {
    throw new AppError(404, "NOT_FOUND", "Scan introuvable.");
  }
  if (user.role !== "SUPER_ADMIN" && scan.scannedById !== user.id) {
    throw new AppError(
      403,
      "FORBIDDEN",
      "Seul l'agent ayant scanné peut décider.",
    );
  }
  await assertEventAccess(user, scan.eventId);

  if (Date.now() - scan.scannedAt.getTime() > 10 * 60_000) {
    throw new AppError(
      409,
      "SCAN_EXPIRED",
      "Le délai de décision est dépassé ; rescanez le billet.",
    );
  }
  if (
    input.decision === "ACCEPTE" &&
    FORBIDDEN_ACCEPT_RESULTS.includes(scan.result)
  ) {
    throw new AppError(
      422,
      "DECISION_NOT_ALLOWED",
      "Ce billet ne peut pas être accepté.",
    );
  }
  if (scan.decision !== null) {
    throw new AppError(
      409,
      "SCAN_ALREADY_DECIDED",
      "Une décision a déjà été prise pour ce scan.",
    );
  }
  if (
    input.decision === "ACCEPTE" &&
    scan.result === "DOUBLON_SUSPECT" &&
    (input.note?.trim().length ?? 0) < 5
  ) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      "Une note d'au moins 5 caractères est obligatoire pour accepter ce scan.",
    );
  }

  const decidedAt = new Date();
  const update = await prisma.scan.updateMany({
    where: { id: scanId, decision: null },
    data: {
      decision: input.decision,
      decisionNote: input.note?.trim() || null,
      decidedAt,
    },
  });

  if (update.count === 0) {
    throw new AppError(
      409,
      "SCAN_ALREADY_DECIDED",
      "Une décision a déjà été prise pour ce scan.",
    );
  }

  return prisma.scan.findUniqueOrThrow({
    where: { id: scanId },
    select: {
      id: true,
      eventId: true,
      ticketId: true,
      result: true,
      decision: true,
      decisionNote: true,
      decidedAt: true,
      gate: true,
      scannedAt: true,
      scannedById: true,
    },
  });
}

export async function listEventScans(eventId: string, query: ListScansQuery) {
  const event = await prisma.event.findUnique({
    where: { id: eventId },
    select: { id: true },
  });
  if (!event) {
    throw new AppError(404, "NOT_FOUND", "Événement introuvable.");
  }

  const where: Prisma.ScanWhereInput = {
    eventId,
    ...(query.result ? { result: query.result } : {}),
    ...(query.decision ? { decision: query.decision } : {}),
    ...(query.scannedById ? { scannedById: query.scannedById } : {}),
    ...(query.from || query.to
      ? {
          scannedAt: {
            ...(query.from ? { gte: query.from } : {}),
            ...(query.to ? { lte: query.to } : {}),
          },
        }
      : {}),
  };
  const [scans, total] = await prisma.$transaction([
    prisma.scan.findMany({
      where,
      select: {
        id: true,
        result: true,
        decision: true,
        decisionNote: true,
        gate: true,
        scannedAt: true,
        decidedAt: true,
        scannedBy: { select: { id: true, firstName: true, lastName: true } },
        ticket: {
          select: {
            id: true,
            reference: true,
            firstName: true,
            lastName: true,
            secondFirstName: true,
            secondLastName: true,
          },
        },
      },
      orderBy: { scannedAt: "desc" },
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
    prisma.scan.count({ where }),
  ]);

  return {
    data: scans.map((scan) => ({
      ...scan,
      scannedBy: {
        id: scan.scannedBy.id,
        name: `${scan.scannedBy.firstName} ${scan.scannedBy.lastName}`,
      },
    })),
    pagination: { page: query.page, pageSize: query.pageSize, total },
  };
}

function getStartOfDayInTimezone(now: Date, timeZone: string): Date {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const values = new Map(parts.map((part) => [part.type, part.value]));
  const localMidnightAsUtc = Date.UTC(
    Number(values.get("year")),
    Number(values.get("month")) - 1,
    Number(values.get("day")),
  );

  let timestamp = localMidnightAsUtc;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const offsetName = new Intl.DateTimeFormat("en-US", {
      timeZone,
      timeZoneName: "longOffset",
    })
      .formatToParts(new Date(timestamp))
      .find((part) => part.type === "timeZoneName")?.value;
    const offset = offsetName?.match(/^GMT([+-])(\d{2}):(\d{2})$/);
    if (offset) {
      const minutes =
        (Number(offset[2]) * 60 + Number(offset[3])) *
        (offset[1] === "+" ? 1 : -1);
      timestamp = localMidnightAsUtc - minutes * 60_000;
    }
  }
  return new Date(timestamp);
}

export async function listMyEventScans(userId: string, eventId: string) {
  await assertEventAccess({ id: userId, role: "AGENT" }, eventId);
  const now = new Date();
  const startOfDay = getStartOfDayInTimezone(now, env.APP_TIMEZONE);
  const [scans, acceptedToday, refusedToday] = await Promise.all([
    prisma.scan.findMany({
      where: { eventId, scannedById: userId },
      select: {
        id: true,
        result: true,
        decision: true,
        gate: true,
        scannedAt: true,
        ticket: {
          select: { reference: true, firstName: true, lastName: true, secondFirstName: true, secondLastName: true },
        },
      },
      orderBy: { scannedAt: "desc" },
      take: 50,
    }),
    prisma.scan.count({
      where: {
        eventId,
        scannedById: userId,
        decision: "ACCEPTE",
        scannedAt: { gte: startOfDay },
      },
    }),
    prisma.scan.count({
      where: {
        eventId,
        scannedById: userId,
        decision: "REFUSE",
        scannedAt: { gte: startOfDay },
      },
    }),
  ]);

  return {
    scans,
    today: { accepted: acceptedToday, refused: refusedToday },
  };
}

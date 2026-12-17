import type { EventStatus, ScanResult, TicketStatus } from "@prisma/client";

export interface ScanPolicyInput {
  payloadValid: boolean;
  ticketFound: boolean;
  ticketEventId: string | null;
  eventId: string;
  eventStatus: EventStatus;
  ticketStatus: TicketStatus | null;
  acceptedScanCount: number;
  lastScannedAt: Date | null;
  now: Date;
  duplicateWindowMinutes: number;
  maxEntriesPerTicket: number | null;
}

export interface ScanPolicyResult {
  result: ScanResult;
  reason: "SCAN_RAPPROCHE" | "MAX_ENTREES_ATTEINT" | null;
}

export function calculateScanResult(input: ScanPolicyInput): ScanPolicyResult {
  if (!input.payloadValid || !input.ticketFound) {
    return { result: "INCONNU", reason: null };
  }
  if (input.ticketEventId !== input.eventId) {
    return { result: "AUTRE_EVENEMENT", reason: null };
  }
  if (input.eventStatus !== "OUVERT") {
    return { result: "EVENEMENT_FERME", reason: null };
  }
  if (input.ticketStatus === "ANNULE") {
    return { result: "ANNULE", reason: null };
  }
  if (
    input.lastScannedAt &&
    input.now.getTime() - input.lastScannedAt.getTime() <
      input.duplicateWindowMinutes * 60_000
  ) {
    return { result: "DOUBLON_SUSPECT", reason: "SCAN_RAPPROCHE" };
  }
  if (
    input.maxEntriesPerTicket !== null &&
    input.acceptedScanCount >= input.maxEntriesPerTicket
  ) {
    return { result: "DOUBLON_SUSPECT", reason: "MAX_ENTREES_ATTEINT" };
  }
  if (input.acceptedScanCount === 0) {
    return { result: "PREMIERE_ENTREE", reason: null };
  }
  return { result: "REENTREE", reason: null };
}

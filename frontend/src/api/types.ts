export type Role = "SUPER_ADMIN" | "GESTIONNAIRE" | "AGENT";
export type EventStatus = "BROUILLON" | "OUVERT" | "CLOTURE";
export type TicketStatus = "VALIDE" | "ANNULE";
export type ScanResult =
  | "INCONNU"
  | "ANNULE"
  | "EVENEMENT_FERME"
  | "AUTRE_EVENEMENT"
  | "PREMIERE_ENTREE"
  | "REENTREE"
  | "DOUBLON_SUSPECT";
export type ScanDecision = "ACCEPTE" | "REFUSE";
export type ScanVerdict = "GREEN" | "ORANGE" | "RED";

export interface User {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: Role;
  mustChangePassword: boolean;
  isActive: boolean;
  assignedEventIds?: string[];
}

export interface Event {
  id: string;
  name: string;
  location: string | null;
  startsAt: string;
  endsAt: string | null;
  status: EventStatus;
  duplicateWindowMinutes: number;
  maxEntriesPerTicket: number | null;
  hasTemplate?: boolean;
  myTicketCount?: number;
}

export interface Page<T> {
  data: T[];
  pagination: { page: number; pageSize: number; total: number };
}

export interface Ticket {
  id: string;
  reference: string;
  firstName: string;
  lastName: string;
  phone: string;
  status: TicketStatus;
  createdAt: string;
  createdBy: { id: string; name: string };
  cancelledAt: string | null;
  cancelReason: string | null;
  scanCount: number;
  entryCount: number;
  lastScan: {
    at: string;
    gate: string | null;
    result: ScanResult;
    decision: ScanDecision | null;
  } | null;
  event: Pick<Event, "id" | "name" | "startsAt" | "location">;
  qrPayload?: string;
}

export interface ScanHistoryItem {
  at: string;
  gate: string | null;
  agentName: string;
  result: ScanResult;
  decision: ScanDecision | null;
}

export interface ScanResponse {
  scanId: string;
  result: ScanResult;
  reason: string | null;
  verdict: ScanVerdict;
  message: string;
  allowedDecisions: ScanDecision[];
  noteRequiredForAccept: boolean;
  decision: ScanDecision | null;
  ticket: Pick<Ticket, "reference" | "firstName" | "lastName" | "status"> | null;
  history: {
    scanCount: number;
    entryCount: number;
    lastScan: ScanHistoryItem | null;
    minutesSinceLastScan: number | null;
  } | null;
}

export interface ScanLog {
  id: string;
  result: ScanResult;
  decision: ScanDecision | null;
  decisionNote: string | null;
  gate: string | null;
  scannedAt: string;
  scannedBy: { id: string; name: string };
  ticket: Pick<Ticket, "id" | "reference" | "firstName" | "lastName"> | null;
}

export interface MyScanRecord {
  id: string;
  result: ScanResult;
  decision: ScanDecision | null;
  gate: string | null;
  scannedAt: string;
  ticket: Pick<Ticket, "reference" | "firstName" | "lastName"> | null;
}

export interface TicketScanRecord {
  id: string;
  at: string;
  gate: string | null;
  result: ScanResult;
  decision: ScanDecision | null;
  note: string | null;
  agentName: string;
}

export interface ApiErrorDetail {
  field?: string;
  message: string;
}

export interface ApiErrorBody {
  code: string;
  message: string;
  details: ApiErrorDetail[];
}

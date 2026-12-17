import { formatInTimeZone } from "date-fns-tz";
import { fr } from "date-fns/locale";
import type { EventStatus, ScanDecision, ScanResult, Ticket } from "../api/types";

const timezone = import.meta.env.VITE_APP_TIMEZONE || "Africa/Douala";

export function formatDate(value: string | Date, pattern = "EEEE d MMMM yyyy"): string {
  return formatInTimeZone(value, timezone, pattern, { locale: fr });
}

export function formatTime(value: string | Date): string {
  return formatInTimeZone(value, timezone, "HH:mm", { locale: fr });
}

export function formatDateTime(value: string | Date): string {
  return formatInTimeZone(value, timezone, "EEE d MMM 'à' HH:mm", { locale: fr });
}

export function eventStatusLabel(status: EventStatus): string {
  return { BROUILLON: "Brouillon", OUVERT: "Ouvert", CLOTURE: "Clôturé" }[status];
}

export function eventStatusTone(status: EventStatus): "neutral" | "ok" | "dark" {
  if (status === "OUVERT") return "ok";
  if (status === "CLOTURE") return "dark";
  return "neutral";
}

export function ticketStatusLabel(ticket: Ticket): string {
  if (ticket.status === "ANNULE") return "Annulé";
  return ticket.entryCount > 0 ? `Entré ×${ticket.entryCount}` : "Valide";
}

export function ticketStatusTone(ticket: Ticket): "danger" | "ok" | "primary" {
  if (ticket.status === "ANNULE") return "danger";
  return ticket.entryCount > 0 ? "ok" : "primary";
}

export function scanResultLabel(result: ScanResult): string {
  const labels: Record<ScanResult, string> = {
    INCONNU: "Inconnu",
    ANNULE: "Billet annulé",
    EVENEMENT_FERME: "Événement clôturé",
    AUTRE_EVENEMENT: "Autre événement",
    PREMIERE_ENTREE: "Première entrée",
    REENTREE: "Ré-entrée",
    DOUBLON_SUSPECT: "Doublon suspect",
  };
  return labels[result];
}

export function scanDecisionLabel(decision: ScanDecision | null): string {
  if (decision === "ACCEPTE") return "Accepté";
  if (decision === "REFUSE") return "Refusé";
  return "En attente";
}

export function safeFilename(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9-]+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();
}

const priceFormatter = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });

/** Montant en francs CFA : « 15 000 FCFA » (recettes, totaux). */
export function formatAmount(value: number): string {
  return `${priceFormatter.format(value).replace(/\u202f|\u00a0/g, " ")} FCFA`;
}

/** Prix d'un billet : « 15 000 FCFA », ou « Gratuit » pour 0. */
export function formatPrice(value: number): string {
  return value === 0 ? "Gratuit" : formatAmount(value);
}

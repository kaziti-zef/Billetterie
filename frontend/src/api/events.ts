import { api } from "./client";
import type { Event, Page, ScanLog, User } from "./types";

export interface EventStats {
  ticketsValid: number;
  ticketsCancelled: number;
  /** Personnes venues (un billet couple entré compte pour 2). */
  attendees: number;
  ticketsEntered: number;
  /** Recette des billets valides, en francs CFA (prix figé de chaque billet). */
  revenue: number;
  byCategory: {
    categoryId: string;
    name: string;
    price: number;
    seats: number;
    ticketsValid: number;
    revenue: number;
    attendees: number;
  }[];
  acceptedEntries: number;
  totalScans: number;
  refusedScans: number;
  suspiciousScans: number;
  unknownScans: number;
  ticketsByCreator: { userId: string; name: string; count: number }[];
  scansByAgent: { userId: string; name: string; count: number }[];
}

export interface Assignment {
  assignedAt: string;
  user: Pick<User, "id" | "firstName" | "lastName" | "email" | "role">;
}

export async function listEvents(status?: Event["status"]): Promise<Event[]> {
  const { data } = await api.get<{ data: Event[] }>("/events", {
    params: status ? { status } : undefined,
  });
  return data.data;
}

export async function getEvent(id: string): Promise<Event> {
  const { data } = await api.get<{ data: Event }>(`/events/${id}`);
  return data.data;
}

export async function createEvent(input: Partial<Event>): Promise<Event> {
  const { data } = await api.post<{ data: Event }>("/events", input);
  return data.data;
}

export async function updateEvent(id: string, input: Partial<Event>): Promise<Event> {
  const { data } = await api.patch<{ data: Event }>(`/events/${id}`, input);
  return data.data;
}

export async function setEventStatus(
  id: string,
  status: Event["status"],
): Promise<Event> {
  const { data } = await api.post<{ data: Event }>(`/events/${id}/status`, {
    status,
  });
  return data.data;
}

export async function getStats(id: string): Promise<EventStats> {
  const { data } = await api.get<{ data: EventStats }>(`/events/${id}/stats`);
  return data.data;
}

export async function listAssignments(id: string): Promise<Assignment[]> {
  const { data } = await api.get<{ data: Assignment[] }>(
    `/events/${id}/assignments`,
  );
  return data.data;
}

export async function addAssignments(id: string, userIds: string[]): Promise<void> {
  await api.post(`/events/${id}/assignments`, { userIds });
}

export async function removeAssignment(id: string, userId: string): Promise<void> {
  await api.delete(`/events/${id}/assignments/${userId}`);
}

export async function listEventScans(
  id: string,
  params: Record<string, string | number | undefined>,
): Promise<Page<ScanLog>> {
  const { data } = await api.get<Page<ScanLog>>(`/events/${id}/scans`, {
    params,
  });
  return data;
}

import { api } from "./client";
import type { Page, Ticket, TicketScanRecord } from "./types";

export interface TicketFilters {
  page?: number;
  pageSize?: number;
  search?: string;
  status?: Ticket["status"];
  entered?: boolean;
  categoryId?: string;
}

export async function listTickets(
  eventId: string,
  filters: TicketFilters,
): Promise<Page<Ticket>> {
  const { data } = await api.get<Page<Ticket>>(`/events/${eventId}/tickets`, {
    params: filters,
  });
  return data;
}

export async function createTicket(
  eventId: string,
  input: {
    firstName: string;
    lastName: string;
    phone: string;
    categoryId?: string;
    secondFirstName?: string;
    secondLastName?: string;
    force?: boolean;
  },
): Promise<Ticket> {
  const { data } = await api.post<{ data: Ticket }>(
    `/events/${eventId}/tickets`,
    input,
  );
  return data.data;
}

export async function getTicket(id: string): Promise<Ticket> {
  const { data } = await api.get<{ data: Ticket }>(`/tickets/${id}`);
  return data.data;
}

export async function updateTicket(
  id: string,
  input: Partial<{ firstName: string; lastName: string; phone: string; secondFirstName: string; secondLastName: string }>,
): Promise<Ticket> {
  const { data } = await api.patch<{ data: Ticket }>(`/tickets/${id}`, input);
  return data.data;
}

export async function cancelTicket(id: string, reason: string): Promise<Ticket> {
  const { data } = await api.post<{ data: Ticket }>(`/tickets/${id}/cancel`, {
    reason,
  });
  return data.data;
}

export async function regenerateQr(id: string): Promise<Ticket> {
  const { data } = await api.post<{ data: Ticket }>(
    `/tickets/${id}/regenerate-qr`,
  );
  return data.data;
}

export async function ticketScans(id: string): Promise<TicketScanRecord[]> {
  const { data } = await api.get<{ data: TicketScanRecord[] }>(`/tickets/${id}/scans`);
  return data.data;
}

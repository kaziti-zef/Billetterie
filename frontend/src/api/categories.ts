import { api } from "./client";
import type { TicketCategory } from "./types";

export interface CategoryInput {
  name: string;
  price: number;
  seats: 1 | 2;
}

export async function listCategories(eventId: string): Promise<TicketCategory[]> {
  const { data } = await api.get<{ data: TicketCategory[] }>(`/events/${eventId}/categories`);
  return data.data;
}

export async function createCategory(eventId: string, input: CategoryInput): Promise<TicketCategory> {
  const { data } = await api.post<{ data: TicketCategory }>(`/events/${eventId}/categories`, input);
  return data.data;
}

export async function updateCategory(
  eventId: string,
  categoryId: string,
  input: Partial<CategoryInput> & { position?: number },
): Promise<TicketCategory> {
  const { data } = await api.patch<{ data: TicketCategory }>(`/events/${eventId}/categories/${categoryId}`, input);
  return data.data;
}

export async function deleteCategory(eventId: string, categoryId: string): Promise<void> {
  await api.delete(`/events/${eventId}/categories/${categoryId}`);
}

import { api } from "./client";
import type { Page, Role, User } from "./types";

export interface UserRecord extends User {
  assignedEvents?: { id: string; name: string; status: string; assignedAt: string }[];
  counts?: { ticketsCreated: number; scans: number };
}

export async function listUsers(params: Record<string, string | number | boolean | undefined>): Promise<Page<UserRecord>> {
  const { data } = await api.get<Page<UserRecord>>("/users", { params });
  return data;
}

export async function getUser(id: string): Promise<UserRecord> {
  const { data } = await api.get<{ data: UserRecord }>(`/users/${id}`);
  return data.data;
}

export async function createUser(input: {
  email: string;
  firstName: string;
  lastName: string;
  role: Role;
  temporaryPassword: string;
  eventIds?: string[];
}): Promise<UserRecord> {
  const { data } = await api.post<{ data: UserRecord }>("/users", input);
  return data.data;
}

export async function updateUser(
  id: string,
  input: Partial<Pick<User, "firstName" | "lastName" | "role" | "isActive">>,
): Promise<UserRecord> {
  const { data } = await api.patch<{ data: UserRecord }>(`/users/${id}`, input);
  return data.data;
}

export async function resetUserPassword(
  id: string,
  temporaryPassword: string,
): Promise<void> {
  await api.post(`/users/${id}/reset-password`, { temporaryPassword });
}

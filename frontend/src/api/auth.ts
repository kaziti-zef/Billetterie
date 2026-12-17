import { api } from "./client";
import type { User } from "./types";

export interface AuthResult {
  token: string;
  user: User;
}

export async function login(email: string, password: string): Promise<AuthResult> {
  const { data } = await api.post<{ data: AuthResult }>("/auth/login", {
    email,
    password,
  });
  return data.data;
}

export async function me(): Promise<User & { assignedEventIds: string[] }> {
  // Le backend renvoie { user, assignedEventIds } : on aplatit pour le store.
  const { data } = await api.get<{ data: { user: User; assignedEventIds: string[] } }>(
    "/auth/me",
  );
  return { ...data.data.user, assignedEventIds: data.data.assignedEventIds };
}

export async function changePassword(
  currentPassword: string,
  newPassword: string,
): Promise<AuthResult> {
  const { data } = await api.post<{ data: AuthResult }>("/auth/change-password", {
    currentPassword,
    newPassword,
  });
  return data.data;
}

import { computed, ref } from "vue";
import { defineStore } from "pinia";
import { changePassword as changePasswordRequest, login as loginRequest, me } from "../api/auth";
import { ApiError } from "../api/client";
import type { User } from "../api/types";
import { clearTemplateCache } from "../api/templates";
import { useThemeStore } from "./theme";

interface StoredAuth {
  token: string;
  user: User;
}

function readAuth(): StoredAuth | null {
  try {
    const raw = localStorage.getItem("billetterie.auth");
    if (!raw) return null;
    const value: unknown = JSON.parse(raw);
    if (
      typeof value === "object" &&
      value !== null &&
      "token" in value &&
      typeof value.token === "string" &&
      "user" in value &&
      typeof value.user === "object" &&
      value.user !== null
    ) {
      return value as StoredAuth;
    }
  } catch {
    localStorage.removeItem("billetterie.auth");
  }
  return null;
}

export const useAuthStore = defineStore("auth", () => {
  const stored = readAuth();
  const token = ref(stored?.token ?? "");
  const user = ref<User | null>(stored?.user ?? null);
  const initialized = ref(false);
  const isAuthenticated = computed(() => Boolean(token.value && user.value));

  function persist(): void {
    if (token.value && user.value) {
      localStorage.setItem(
        "billetterie.auth",
        JSON.stringify({ token: token.value, user: user.value }),
      );
    } else {
      localStorage.removeItem("billetterie.auth");
    }
  }

  function setAuth(value: StoredAuth): void {
    token.value = value.token;
    user.value = value.user;
    persist();
  }

  async function initialize(): Promise<void> {
    if (initialized.value) return;
    initialized.value = true;
    if (!token.value) return;
    try {
      user.value = await me();
      persist();
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        logout();
        return;
      }
      if (!user.value) logout();
    }
  }

  async function signIn(email: string, password: string): Promise<void> {
    setAuth(await loginRequest(email, password));
  }

  async function updatePassword(
    currentPassword: string,
    newPassword: string,
  ): Promise<void> {
    setAuth(await changePasswordRequest(currentPassword, newPassword));
  }

  function logout(): void {
    token.value = "";
    user.value = null;
    initialized.value = true;
    persist();
    clearTemplateCache();
    useThemeStore().reset();
  }

  window.addEventListener("billetterie:session-expired", logout);

  return {
    token,
    user,
    initialized,
    isAuthenticated,
    initialize,
    signIn,
    updatePassword,
    logout,
    setAuth,
  };
});

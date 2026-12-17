import axios, {
  AxiosError,
  type InternalAxiosRequestConfig,
} from "axios";
import type { ApiErrorBody } from "./types";
import { useToast } from "../composables/useToast";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details: ApiErrorBody["details"] = [],
  ) {
    super(message);
    this.name = "ApiError";
  }
}

const readStoredToken = (): string | null => {
  try {
    const raw = localStorage.getItem("billetterie.auth");
    if (!raw) return null;
    const value: unknown = JSON.parse(raw);
    if (
      typeof value === "object" &&
      value !== null &&
      "token" in value &&
      typeof value.token === "string"
    ) {
      return value.token;
    }
  } catch {
    localStorage.removeItem("billetterie.auth");
  }
  return null;
};

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:3000/api",
  timeout: 15_000,
});

api.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = readStoredToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<{ error?: Partial<ApiErrorBody> }>) => {
    const status = error.response?.status ?? 0;
    const body = error.response?.data?.error;
    const apiError = new ApiError(
      status,
      body?.code ?? (status ? "REQUEST_FAILED" : "NETWORK_ERROR"),
      body?.message ??
        (status ? "Une erreur est survenue." : "Pas de connexion. Réessayez."),
      body?.details ?? [],
    );

    if (status === 401 && !error.config?.url?.endsWith("/auth/login")) {
      localStorage.removeItem("billetterie.auth");
      window.dispatchEvent(new CustomEvent("billetterie:session-expired"));
    } else if (status === 403 && apiError.code === "PASSWORD_CHANGE_REQUIRED") {
      window.dispatchEvent(new CustomEvent("billetterie:password-required"));
    } else if (!status) {
      useToast().error("Pas de connexion. Réessayez.");
    }

    return Promise.reject(apiError);
  },
);

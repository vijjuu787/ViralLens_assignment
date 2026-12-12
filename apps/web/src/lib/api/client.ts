import axios from "axios";
import { isUnauthorized } from "@/lib/api/errors";

export const UNAUTHORIZED_EVENT = "virallens:unauthorized";

export const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:5000";

export const api = axios.create({
  baseURL: apiBaseUrl,
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
  },
});

const authPaths = ["/api/auth/login", "/api/auth/signup", "/api/auth/logout", "/api/auth/me"];

api.interceptors.request.use((config) => {
  if (typeof FormData !== "undefined" && config.data instanceof FormData) {
    config.headers.delete("Content-Type");
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    if (
      isUnauthorized(error) &&
      axios.isAxiosError(error) &&
      typeof window !== "undefined" &&
      process.env.NODE_ENV !== "test"
    ) {
      const requestUrl = error.config?.url ?? "";
      const isAuthRequest = authPaths.some((path) => requestUrl.includes(path));
      const path = window.location.pathname;
      const onAuthPage = path === "/login" || path === "/signup";
      if (!isAuthRequest && !onAuthPage) {
        window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
      }
    }

    return Promise.reject(error);
  },
);

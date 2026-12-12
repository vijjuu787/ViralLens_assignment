import type { AuthSuccessResponse, AuthUser, LogoutResponse } from "@virallens/shared";
import { api } from "@/lib/api/client";

export async function signup(input: {
  name: string;
  email: string;
  password: string;
}): Promise<AuthUser> {
  const response = await api.post<AuthSuccessResponse>("/api/auth/signup", input);
  return response.data.user;
}

export async function login(input: { email: string; password: string }): Promise<AuthUser> {
  const response = await api.post<AuthSuccessResponse>("/api/auth/login", input);
  return response.data.user;
}

export async function logout(): Promise<void> {
  await api.post<LogoutResponse>("/api/auth/logout");
}

export async function getCurrentUser(): Promise<AuthUser> {
  const response = await api.get<AuthSuccessResponse>("/api/auth/me");
  return response.data.user;
}

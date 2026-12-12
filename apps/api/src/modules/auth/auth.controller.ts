import type { AuthSuccessResponse, LogoutResponse } from "@virallens/shared";
import type { Request, Response } from "express";
import { getAuthUser } from "../../middleware/require-auth.js";
import { clearAuthCookie, setAuthCookie } from "./auth.cookies.js";
import { login, parseLogin, parseSignup, signup } from "./auth.service.js";

export async function signupHandler(request: Request, response: Response): Promise<void> {
  const user = await signup(parseSignup(request.body));
  setAuthCookie(response, user.id);

  const body: AuthSuccessResponse = {
    success: true,
    user,
  };
  response.status(201).json(body);
}

export async function loginHandler(request: Request, response: Response): Promise<void> {
  const user = await login(parseLogin(request.body));
  setAuthCookie(response, user.id);

  const body: AuthSuccessResponse = {
    success: true,
    user,
  };
  response.status(200).json(body);
}

export async function logoutHandler(_request: Request, response: Response): Promise<void> {
  clearAuthCookie(response);

  const body: LogoutResponse = {
    success: true,
    message: "Logged out",
  };
  response.status(200).json(body);
}

export async function meHandler(request: Request, response: Response): Promise<void> {
  const body: AuthSuccessResponse = {
    success: true,
    user: getAuthUser(request),
  };
  response.status(200).json(body);
}

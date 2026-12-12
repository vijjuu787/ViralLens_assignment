import type { Request } from "express";
import { prisma } from "../config/prisma.js";
import { asyncHandler } from "../utils/async-handler.js";
import { ACCESS_TOKEN_COOKIE, readCookie } from "../modules/auth/auth.cookies.js";
import { verifyAccessToken } from "../modules/auth/auth.tokens.js";
import type { AuthenticatedUser } from "../modules/auth/auth.types.js";
import { HttpError } from "./error-handler.js";

export function getAuthUser(request: Request): AuthenticatedUser {
  if (!request.auth) {
    throw new HttpError(401, "Authentication required");
  }

  return request.auth;
}

export const requireAuth = asyncHandler(async (request, _response, next) => {
  const token = readCookie(request.headers.cookie, ACCESS_TOKEN_COOKIE);
  if (!token) {
    throw new HttpError(401, "Authentication required");
  }

  let userId: string;
  try {
    userId = verifyAccessToken(token);
  } catch {
    throw new HttpError(401, "Authentication required");
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, email: true },
  });

  if (!user) {
    throw new HttpError(401, "Authentication required");
  }

  request.auth = user;
  next();
});

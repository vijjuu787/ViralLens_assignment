import type { CookieOptions, Response } from "express";
import { env } from "../../config/env.js";
import { accessTokenTtlMs, createAccessToken } from "./auth.tokens.js";

export const ACCESS_TOKEN_COOKIE = "access_token";

export function authCookieOptions(): CookieOptions {
  const options: CookieOptions = {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: env.COOKIE_SAME_SITE,
    path: "/",
    maxAge: accessTokenTtlMs(),
  };

  if (env.COOKIE_DOMAIN) {
    options.domain = env.COOKIE_DOMAIN;
  }

  return options;
}

export function setAuthCookie(response: Response, userId: string): void {
  response.cookie(ACCESS_TOKEN_COOKIE, createAccessToken(userId), authCookieOptions());
}

export function clearAuthCookie(response: Response): void {
  const options = authCookieOptions();
  response.clearCookie(ACCESS_TOKEN_COOKIE, {
    httpOnly: options.httpOnly,
    secure: options.secure,
    sameSite: options.sameSite,
    path: options.path,
    domain: options.domain,
  });
}

export function readCookie(cookieHeader: string | undefined, name: string): string | undefined {
  if (!cookieHeader) {
    return undefined;
  }

  for (const part of cookieHeader.split(";")) {
    const separator = part.indexOf("=");
    if (separator === -1) {
      continue;
    }

    const key = part.slice(0, separator).trim();
    if (key !== name) {
      continue;
    }

    const value = part.slice(separator + 1).trim();
    try {
      return decodeURIComponent(value);
    } catch {
      return undefined;
    }
  }

  return undefined;
}

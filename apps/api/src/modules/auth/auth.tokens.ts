import jwt from "jsonwebtoken";
import { env } from "../../config/env.js";
import { parseDurationMs } from "../../utils/duration.js";

const ISSUER = "virallens";
const AUDIENCE = "virallens-api";

export function accessTokenTtlMs(): number {
  const ttl = parseDurationMs(env.JWT_ACCESS_EXPIRES_IN);
  if (ttl === undefined) {
    throw new Error("JWT_ACCESS_EXPIRES_IN is invalid");
  }
  return ttl;
}

export function createAccessToken(userId: string): string {
  return jwt.sign({}, env.JWT_ACCESS_SECRET, {
    algorithm: "HS256",
    expiresIn: Math.floor(accessTokenTtlMs() / 1000),
    issuer: ISSUER,
    audience: AUDIENCE,
    subject: userId,
  });
}

export function verifyAccessToken(token: string): string {
  const payload = jwt.verify(token, env.JWT_ACCESS_SECRET, {
    algorithms: ["HS256"],
    issuer: ISSUER,
    audience: AUDIENCE,
  });

  if (typeof payload === "string" || typeof payload.sub !== "string" || payload.sub.length === 0) {
    throw new Error("Invalid access token");
  }

  return payload.sub;
}

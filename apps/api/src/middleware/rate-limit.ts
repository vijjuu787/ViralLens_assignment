import type { RequestHandler } from "express";
import { HttpError } from "./error-handler.js";

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();

interface RateLimitOptions {
  windowMs: number;
  max: number;
  keyPrefix: string;
}

export function rateLimit(options: RateLimitOptions): RequestHandler {
  return (request, _response, next) => {
    const now = Date.now();
    if (buckets.size > 1_000) {
      for (const [key, bucket] of buckets) {
        if (bucket.resetAt <= now) {
          buckets.delete(key);
        }
      }
    }

    const ip = request.ip ?? request.socket.remoteAddress ?? "unknown";
    const key = `${options.keyPrefix}:${ip}`;
    const existing = buckets.get(key);

    if (!existing || existing.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + options.windowMs });
      next();
      return;
    }

    if (existing.count >= options.max) {
      next(new HttpError(429, "Too many attempts. Try again later."));
      return;
    }

    existing.count += 1;
    next();
  };
}

export function resetRateLimits(): void {
  buckets.clear();
}

export const loginRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  keyPrefix: "login",
});

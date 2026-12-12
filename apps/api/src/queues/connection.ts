import { Redis, type RedisOptions } from "ioredis";
import { env } from "../config/env.js";

export function getRedisOptions(): RedisOptions {
  const url = new URL(env.REDIS_URL);
  const port = url.port ? Number(url.port) : 6379;

  const options: RedisOptions = {
    host: url.hostname,
    port,
    maxRetriesPerRequest: null,
  };

  if (url.username) {
    options.username = decodeURIComponent(url.username);
  }

  if (url.password) {
    options.password = decodeURIComponent(url.password);
  }

  if (url.protocol === "rediss:") {
    options.tls = {};
  }

  return options;
}

export function createRedisConnection(): Redis {
  const redis = new Redis(getRedisOptions());

  redis.on("error", (error: Error) => {
    console.error("Redis connection error", error.message);
  });

  return redis;
}

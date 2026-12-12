import dotenv from "dotenv";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { parseDurationMs } from "../utils/duration.js";

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../..",
);

dotenv.config({ path: path.join(repoRoot, ".env"), quiet: true });

const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    API_PORT: z.coerce.number().int().positive().default(5000),
    DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
    DATABASE_APP_URL: z.string().min(1, "DATABASE_APP_URL is required"),
    DATABASE_WORKER_URL: z.string().optional(),
    REDIS_URL: z.string().min(1, "REDIS_URL is required"),
    CORS_ORIGIN: z.string().min(1).default("http://localhost:3000"),
    JWT_ACCESS_SECRET: z
      .string()
      .min(32, "JWT_ACCESS_SECRET must be at least 32 characters"),
    JWT_ACCESS_EXPIRES_IN: z
      .string()
      .default("15m")
      .refine((value) => parseDurationMs(value) !== undefined, {
        message:
          "JWT_ACCESS_EXPIRES_IN must be a positive duration up to 24h, such as 15m",
      }),
    COOKIE_SECURE: z.enum(["true", "false"]).default("false"),
    COOKIE_SAME_SITE: z.enum(["lax", "strict", "none"]).default("lax"),
    COOKIE_DOMAIN: z.string().optional(),
    MINIO_ENDPOINT: z.string().optional().default(""),
    MINIO_ACCESS_KEY: z.string().optional().default(""),
    MINIO_SECRET_KEY: z.string().optional().default(""),
    MINIO_BUCKET: z.string().optional().default("virallens-documents"),
    MINIO_REGION: z.string().optional().default("us-east-1"),
    MAX_FILE_SIZE_MB: z.coerce.number().int().positive().max(100).default(25),
    OCR_LANGUAGE: z.string().min(1).default("eng"),
    OCR_CACHE_DIR: z.string().optional().default(""),
  })
  .transform((value) => ({
    ...value,
    COOKIE_SECURE: value.COOKIE_SECURE === "true",
    COOKIE_DOMAIN:
      value.COOKIE_DOMAIN && value.COOKIE_DOMAIN.length > 0
        ? value.COOKIE_DOMAIN
        : undefined,
    MAX_FILE_SIZE_BYTES: value.MAX_FILE_SIZE_MB * 1024 * 1024,
    OCR_CACHE_DIR:
      value.OCR_CACHE_DIR && value.OCR_CACHE_DIR.length > 0
        ? value.OCR_CACHE_DIR
        : path.join(os.tmpdir(), "virallens-ocr"),
    DATABASE_WORKER_URL:
      value.DATABASE_WORKER_URL && value.DATABASE_WORKER_URL.length > 0
        ? value.DATABASE_WORKER_URL
        : undefined,
  }));

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const details = parsed.error.issues
    .map((issue) => `${issue.path.join(".") || "env"}: ${issue.message}`)
    .join("\n");
  console.error(`Invalid environment variables:\n${details}`);
  process.exit(1);
}

function databaseUsername(connectionString: string): string {
  try {
    return decodeURIComponent(new URL(connectionString).username);
  } catch {
    return "";
  }
}

const migrationUser = databaseUsername(parsed.data.DATABASE_URL);
const appUser = databaseUsername(parsed.data.DATABASE_APP_URL);

if (!appUser || appUser === migrationUser) {
  console.error(
    "DATABASE_APP_URL must use the virallens_app role, not the migration role in DATABASE_URL",
  );
  process.exit(1);
}

if (parsed.data.DATABASE_WORKER_URL) {
  const workerUser = databaseUsername(parsed.data.DATABASE_WORKER_URL);
  if (!workerUser || workerUser === migrationUser) {
    console.error(
      "DATABASE_WORKER_URL must use the virallens_worker role, not the migration role",
    );
    process.exit(1);
  }
}

if (parsed.data.NODE_ENV === "production" && !parsed.data.COOKIE_SECURE) {
  console.error("COOKIE_SECURE must be true in production");
  process.exit(1);
}

if (parsed.data.COOKIE_SAME_SITE === "none" && !parsed.data.COOKIE_SECURE) {
  console.error("COOKIE_SAME_SITE=none requires COOKIE_SECURE=true");
  process.exit(1);
}

if (parsed.data.NODE_ENV !== "test") {
  const failures: string[] = [];
  const endpoint = parsed.data.MINIO_ENDPOINT;
  if (!endpoint) {
    failures.push("MINIO_ENDPOINT: MINIO_ENDPOINT is required");
  } else {
    try {
      const url = new URL(endpoint);
      if (url.protocol !== "http:" && url.protocol !== "https:") {
        failures.push("MINIO_ENDPOINT: must be an http(s) URL");
      }
    } catch {
      failures.push("MINIO_ENDPOINT: must be an http(s) URL");
    }
  }

  if (parsed.data.MINIO_ACCESS_KEY.length < 3) {
    failures.push("MINIO_ACCESS_KEY: MINIO_ACCESS_KEY is required");
  }

  if (parsed.data.MINIO_SECRET_KEY.length < 8) {
    failures.push("MINIO_SECRET_KEY: MINIO_SECRET_KEY must be at least 8 characters");
  }

  if (!/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(parsed.data.MINIO_BUCKET)) {
    failures.push("MINIO_BUCKET: must be a valid bucket name");
  }

  if (!parsed.data.MINIO_REGION) {
    failures.push("MINIO_REGION: MINIO_REGION is required");
  }

  if (failures.length > 0) {
    console.error(`Invalid environment variables:\n${failures.join("\n")}`);
    process.exit(1);
  }
}

export const env = parsed.data;
export type Env = typeof env;

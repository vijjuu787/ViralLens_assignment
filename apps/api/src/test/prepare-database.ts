import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "pg";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const apiRoot = path.join(repoRoot, "apps/api");
const TEST_DATABASE = "virallens_test";

export interface TestDatabase {
  adminUrl: string;
  appUrl: string;
  workerUrl: string;
}

function readEnvFile(filePath: string): Record<string, string> {
  const values: Record<string, string> = {};
  const text = fs.readFileSync(filePath, "utf8");

  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#") || !trimmed.includes("=")) {
      continue;
    }

    const separator = trimmed.indexOf("=");
    const key = trimmed.slice(0, separator).trim();
    let value = trimmed.slice(separator + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    values[key] = value;
  }

  return values;
}

function withDatabase(
  connectionString: string,
  database: string,
  username?: string,
  password?: string,
): string {
  const url = new URL(connectionString);
  if (username !== undefined) {
    url.username = username;
  }
  if (password !== undefined) {
    url.password = password;
  }
  url.pathname = `/${database}`;
  return url.toString();
}

let prepared: TestDatabase | undefined;

export async function prepareTestEnv(): Promise<TestDatabase> {
  if (prepared) {
    return prepared;
  }

  const fileEnv = readEnvFile(path.join(repoRoot, ".env"));
  const adminBase = fileEnv.DATABASE_URL;
  const redisUrl = fileEnv.REDIS_URL;

  if (!adminBase || !redisUrl) {
    throw new Error("DATABASE_URL and REDIS_URL must be set in .env before running tests");
  }

  const maintenance = new Client({ connectionString: adminBase });
  await maintenance.connect();
  const existing = await maintenance.query("SELECT 1 FROM pg_database WHERE datname = $1", [TEST_DATABASE]);
  if (existing.rowCount === 0) {
    await maintenance.query(`CREATE DATABASE "${TEST_DATABASE}"`);
  }
  await maintenance.end();

  const adminUrl = withDatabase(adminBase, TEST_DATABASE);
  const appUrl = withDatabase(adminBase, TEST_DATABASE, "virallens_app", "virallens_app");
  const workerUrl = withDatabase(adminBase, TEST_DATABASE, "virallens_worker", "virallens_worker");

  try {
    execFileSync(path.join(repoRoot, "node_modules/.bin/prisma"), ["migrate", "deploy"], {
      cwd: apiRoot,
      env: { ...process.env, DATABASE_URL: adminUrl },
      stdio: ["ignore", "pipe", "pipe"],
      encoding: "utf8",
    });
  } catch (error) {
    const stderr =
      error instanceof Error && "stderr" in error ? String((error as { stderr?: unknown }).stderr) : "";
    throw new Error(`prisma migrate deploy failed for ${TEST_DATABASE}\n${stderr}`);
  }

  process.env.NODE_ENV = "test";
  process.env.DATABASE_URL = adminUrl;
  process.env.DATABASE_APP_URL = appUrl;
  process.env.DATABASE_WORKER_URL = workerUrl;
  process.env.REDIS_URL = redisUrl;
  process.env.CORS_ORIGIN = fileEnv.CORS_ORIGIN || "http://localhost:3000";
  process.env.JWT_ACCESS_SECRET = "test-only-jwt-secret-with-32-characters-min";
  process.env.JWT_ACCESS_EXPIRES_IN = "15m";
  process.env.COOKIE_SECURE = "false";
  process.env.COOKIE_SAME_SITE = "lax";
  delete process.env.COOKIE_DOMAIN;

  prepared = { adminUrl, appUrl, workerUrl };
  return prepared;
}

export async function resetTestData(adminUrl: string): Promise<void> {
  const client = new Client({ connectionString: adminUrl });
  await client.connect();
  try {
    await client.query("TRUNCATE TABLE users RESTART IDENTITY CASCADE");
  } finally {
    await client.end();
  }
}

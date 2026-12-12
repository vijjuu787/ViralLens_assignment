import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client.js";
import { env } from "./env.js";

function connectionString(): string {
  if (process.env.VIRALLENS_PROCESS_ROLE === "worker") {
    if (!env.DATABASE_WORKER_URL) {
      throw new Error("DATABASE_WORKER_URL is required for the document worker");
    }
    return env.DATABASE_WORKER_URL;
  }
  return env.DATABASE_APP_URL;
}

const adapter = new PrismaPg({
  connectionString: connectionString(),
});

export const prisma = new PrismaClient({ adapter });

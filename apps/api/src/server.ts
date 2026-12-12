import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { prisma } from "./config/prisma.js";
import { assertRuntimeRoleEnforcesRls } from "./db/runtime-role.js";
import { closeDocumentQueue, getDocumentQueue } from "./queues/document-queue.js";
import { ensureStorageReady } from "./storage/index.js";

const app = createApp();

async function start(): Promise<void> {
  try {
    await assertRuntimeRoleEnforcesRls();
    await ensureStorageReady();
  } catch (error) {
    const message = error instanceof Error ? error.message : "Startup check failed";
    console.error(
      message.replace(/postgres(?:ql)?:\/\/\S+/gi, "postgresql://[redacted]"),
    );
    process.exit(1);
  }

  const server = app.listen(env.API_PORT, () => {
    if (!server.address()) {
      return;
    }

    console.info(`ViralLens API listening on http://localhost:${env.API_PORT}`);
    console.info(`BullMQ queue "${getDocumentQueue().name}" initialized`);
  });

  server.on("error", (error: NodeJS.ErrnoException) => {
    console.error(`Failed to start API on port ${env.API_PORT}: ${error.message}`);
    process.exit(1);
  });

  let shuttingDown = false;

  async function shutdown(signal: string): Promise<void> {
    if (shuttingDown) {
      return;
    }

    shuttingDown = true;
    console.info(`Received ${signal}, shutting down`);

    await new Promise<void>((resolve, reject) => {
      server.close((error) => {
        if (error) {
          reject(error);
          return;
        }
        resolve();
      });
    });

    await closeDocumentQueue();
    await prisma.$disconnect();
    process.exit(0);
  }

  process.on("SIGINT", () => {
    void shutdown("SIGINT");
  });

  process.on("SIGTERM", () => {
    void shutdown("SIGTERM");
  });
}

void start();

import { Worker } from "bullmq";
import { getRedisOptions } from "./connection.js";
import { DOCUMENT_QUEUE_NAME } from "./names.js";

const worker = new Worker(
  DOCUMENT_QUEUE_NAME,
  async (job) => {
    // Processors for parsing, embedding, and indexing are added in a later phase.
    // When they query Postgres they must call withUserContext using the owning
    // user id stored in the trusted job payload, through DATABASE_WORKER_URL
    // (virallens_worker). That role has no BYPASSRLS and is not the table owner.
    console.info(`Received job ${job.id ?? "unknown"} (${job.name}) with no processor`);
  },
  { connection: getRedisOptions() },
);

worker.on("error", (error: Error) => {
  console.error("Document worker error", error.message);
});

async function shutdown(): Promise<void> {
  await worker.close();
  process.exit(0);
}

process.on("SIGINT", () => {
  void shutdown();
});

process.on("SIGTERM", () => {
  void shutdown();
});

console.info(`Document worker listening on queue "${DOCUMENT_QUEUE_NAME}"`);

process.env.VIRALLENS_PROCESS_ROLE = "worker";

const { env } = await import("../config/env.js");

if (!env.DATABASE_WORKER_URL) {
  console.error("DATABASE_WORKER_URL is required for the document worker");
  process.exit(1);
}

const { Worker } = await import("bullmq");
const { getRedisOptions } = await import("./connection.js");
const { DOCUMENT_QUEUE_NAME, EXTRACT_PDF_JOB_NAME } = await import("./names.js");
const { processExtractPdfJob } = await import("../modules/pdf-parser/pdf-parser.job.js");
const { prisma } = await import("../config/prisma.js");

const worker = new Worker(
  DOCUMENT_QUEUE_NAME,
  async (job) => {
    if (job.name !== EXTRACT_PDF_JOB_NAME) {
      console.info(`Ignoring document job ${job.id ?? "unknown"} (${job.name})`);
      return;
    }
    await processExtractPdfJob(job.data);
  },
  { connection: getRedisOptions(), concurrency: 1 },
);

worker.on("error", (error: Error) => {
  console.error("Document worker error", error.message);
});

async function shutdown(): Promise<void> {
  await worker.close();
  await prisma.$disconnect();
  process.exit(0);
}

process.on("SIGINT", () => {
  void shutdown();
});

process.on("SIGTERM", () => {
  void shutdown();
});

console.info(`Document worker listening on queue "${DOCUMENT_QUEUE_NAME}"`);

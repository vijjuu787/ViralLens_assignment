import { Queue } from "bullmq";
import { getRedisOptions } from "./connection.js";
import { DOCUMENT_QUEUE_NAME } from "./names.js";

let documentQueue: Queue | undefined;

export function getDocumentQueue(): Queue {
  if (!documentQueue) {
    documentQueue = new Queue(DOCUMENT_QUEUE_NAME, {
      connection: getRedisOptions(),
      defaultJobOptions: {
        removeOnComplete: 100,
        removeOnFail: 500,
        attempts: 1,
      },
    });

    documentQueue.on("error", (error: Error) => {
      console.error("Document queue error", error.message);
    });
  }

  return documentQueue;
}

export async function closeDocumentQueue(): Promise<void> {
  if (!documentQueue) {
    return;
  }
  const current = documentQueue;
  documentQueue = undefined;
  await current.close();
}

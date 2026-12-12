import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { z } from "zod";
import { HttpError } from "../../middleware/error-handler.js";
import { getObjectStorage } from "../../storage/index.js";
import { PdfExtractionError } from "./pdf-parser.errors.js";
import {
  claimExtractionWork,
  saveFailedExtraction,
  saveSuccessfulExtraction,
} from "./pdf-parser.service.js";
import { extractPdfAtPath } from "./services/text-extraction.service.js";

const extractPdfJobSchema = z.object({
  userId: z.uuid(),
  documentId: z.uuid(),
  versionId: z.uuid(),
  force: z.boolean(),
});

async function readStoredPdf(storageKey: string): Promise<Buffer> {
  const stored = await getObjectStorage().getFile(storageKey);
  const chunks: Buffer[] = [];
  try {
    for await (const chunk of stored.stream) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
  } catch (error) {
    stored.stream.destroy();
    throw error;
  }
  return Buffer.concat(chunks);
}

function failureMessage(error: unknown): { code: string; message: string } {
  if (error instanceof PdfExtractionError) {
    return { code: error.code, message: error.message };
  }
  if (error instanceof HttpError) {
    return { code: "STORAGE", message: "The stored PDF could not be loaded" };
  }
  return { code: "UNKNOWN", message: "The PDF could not be processed" };
}

export async function processExtractPdfJob(data: unknown): Promise<void> {
  const parsed = extractPdfJobSchema.safeParse(data);
  if (!parsed.success) {
    console.error("Rejected extract-pdf job with an invalid payload");
    throw new Error("Invalid extract-pdf job payload");
  }

  const { userId, documentId, versionId, force } = parsed.data;
  const work = await claimExtractionWork(userId, documentId, versionId, force);
  if (!work) {
    console.info(`Skipped PDF extraction document=${documentId} version=${versionId}`);
    return;
  }

  const directory = await mkdtemp(path.join(os.tmpdir(), "virallens-pdf-"));
  const filePath = path.join(directory, "document.pdf");
  try {
    console.info(`PDF extraction started document=${documentId} version=${versionId}`);
    const bytes = await readStoredPdf(work.storageKey);
    await writeFile(filePath, bytes);
    const draft = await extractPdfAtPath(filePath);
    await saveSuccessfulExtraction(userId, documentId, versionId, draft);
    console.info(
      `PDF extraction ready document=${documentId} version=${versionId} pages=${draft.totalPages} method=${draft.extractionMethod}`,
    );
  } catch (error) {
    const failure = failureMessage(error);
    console.error(
      `PDF extraction failed document=${documentId} version=${versionId} code=${failure.code}`,
    );
    await saveFailedExtraction(userId, documentId, versionId, failure.message);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

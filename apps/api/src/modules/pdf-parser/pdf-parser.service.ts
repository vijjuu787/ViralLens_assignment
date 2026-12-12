import { randomUUID } from "node:crypto";
import type {
  ExtractedDocument,
  ExtractedListSummary,
  ExtractedPageSummary,
  ExtractedTableSummary,
  ExtractionMethodName,
  ExtractionStatusName,
  ProcessDocumentResponse,
} from "@virallens/shared";
import { Prisma } from "../../generated/prisma/client.js";
import { withUserContext } from "../../db/user-context.js";
import { HttpError } from "../../middleware/error-handler.js";
import { getDocumentQueue } from "../../queues/document-queue.js";
import { EXTRACT_PDF_JOB_NAME } from "../../queues/names.js";
import type { DraftDocument, DraftPage } from "./pdf-parser.types.js";

const PROCESSING_MESSAGE = "This document is already being processed";
const ALREADY_PROCESSED_MESSAGE = "This document has already been processed";

function asJson(value: unknown): Prisma.InputJsonValue {
  const parsed: unknown = JSON.parse(JSON.stringify(value ?? []));
  if (
    typeof parsed === "string" ||
    typeof parsed === "number" ||
    typeof parsed === "boolean"
  ) {
    return parsed;
  }
  if (Array.isArray(parsed) || (typeof parsed === "object" && parsed !== null)) {
    return parsed as Prisma.InputJsonValue;
  }
  return [];
}

function stringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter((item): item is string => typeof item === "string");
}

function stringMatrix(value: unknown): string[][] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.map((row) => stringArray(row));
}

function listArray(value: unknown): ExtractedListSummary[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const lists: ExtractedListSummary[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") {
      continue;
    }
    const record = item as Record<string, unknown>;
    lists.push({
      ordered: record.ordered === true,
      items: stringArray(record.items),
    });
  }
  return lists;
}

function pageMethod(value: string): "TEXT" | "OCR" {
  return value === "OCR" ? "OCR" : "TEXT";
}

function documentMethod(value: string | null): ExtractionMethodName | null {
  if (value === "TEXT" || value === "OCR" || value === "MIXED") {
    return value;
  }
  return null;
}

function extractionStatus(value: string): ExtractionStatusName {
  if (value === "READY" || value === "FAILED" || value === "PROCESSING") {
    return value;
  }
  return "PROCESSING";
}

type StoredExtraction = {
  documentId: string;
  versionId: string;
  status: string;
  extractionMethod: string | null;
  totalPages: number;
  title: string | null;
  author: string | null;
  creationDate: string | null;
  errorMessage: string | null;
  pages: Array<{
    pageNumber: number;
    text: string;
    headings: unknown;
    paragraphs: unknown;
    lists: unknown;
    extractionMethod: string;
    ocrError: string | null;
    tables: Array<{
      headers: unknown;
      rows: unknown;
      pageNumber: number;
      tableIndex: number;
    }>;
  }>;
};

function toPage(page: StoredExtraction["pages"][number]): ExtractedPageSummary {
  const tables: ExtractedTableSummary[] = [...page.tables]
    .sort((left, right) => left.tableIndex - right.tableIndex)
    .map((table) => ({
      headers: stringArray(table.headers),
      rows: stringMatrix(table.rows),
      pageNumber: table.pageNumber,
    }));
  return {
    pageNumber: page.pageNumber,
    text: page.text,
    headings: stringArray(page.headings),
    paragraphs: stringArray(page.paragraphs),
    lists: listArray(page.lists),
    tables,
    extractionMethod: pageMethod(page.extractionMethod),
    ocrError: page.ocrError,
  };
}

function toExtractedDocument(extraction: StoredExtraction): ExtractedDocument {
  return {
    documentId: extraction.documentId,
    versionId: extraction.versionId,
    status: extractionStatus(extraction.status),
    extractionMethod: documentMethod(extraction.extractionMethod),
    totalPages: extraction.totalPages,
    pages: extraction.pages.map(toPage),
    metadata: {
      title: extraction.title,
      author: extraction.author,
      creationDate: extraction.creationDate,
    },
    errorMessage: extraction.errorMessage,
  };
}

const extractionInclude = {
  pages: {
    orderBy: { pageNumber: "asc" as const },
    include: { tables: { orderBy: { tableIndex: "asc" as const } } },
  },
};

export async function requestDocumentProcessing(
  userId: string,
  documentId: string,
  force: boolean,
): Promise<ProcessDocumentResponse> {
  const queued = await withUserContext(userId, async (tx) => {
    await tx.$queryRaw`SELECT id FROM documents WHERE id = CAST(${documentId} AS uuid) FOR UPDATE`;
    const document = await tx.document.findFirst({
      where: { id: documentId, userId },
      include: { activeVersion: true },
    });
    if (!document) {
      throw new HttpError(404, "Document not found");
    }
    if (document.status === "DELETING") {
      throw new HttpError(409, "This document is being deleted");
    }
    const version = document.activeVersion;
    if (!version) {
      throw new HttpError(404, "Document version not found");
    }

    const existing = await tx.documentExtraction.findUnique({
      where: { versionId: version.id },
    });
    if (existing?.status === "PROCESSING" && !force) {
      throw new HttpError(409, PROCESSING_MESSAGE);
    }
    if (existing?.status === "READY" && !force) {
      throw new HttpError(409, ALREADY_PROCESSED_MESSAGE);
    }

    await tx.document.update({
      where: { id: document.id },
      data: { status: "PROCESSING", errorMessage: null },
    });
    await tx.documentVersion.update({
      where: { id: version.id },
      data: { status: "PROCESSING" },
    });
    await tx.documentExtraction.upsert({
      where: { versionId: version.id },
      create: {
        userId,
        documentId: document.id,
        versionId: version.id,
        status: "PROCESSING",
      },
      update: {
        status: "PROCESSING",
        errorMessage: null,
      },
    });

    return { documentId: document.id, versionId: version.id };
  });

  try {
    await getDocumentQueue().add(
      EXTRACT_PDF_JOB_NAME,
      { userId, documentId: queued.documentId, versionId: queued.versionId, force },
      { jobId: `extract-pdf-${queued.versionId}-${randomUUID()}` },
    );
  } catch (error) {
    console.error(
      `Could not queue PDF extraction document=${queued.documentId} code=${error instanceof Error ? error.name : "Error"}`,
    );
    await saveFailedExtraction(
      userId,
      queued.documentId,
      queued.versionId,
      "Document processing could not be started",
    );
    throw new HttpError(500, "Document processing could not be started");
  }

  console.info(
    `Queued PDF extraction document=${queued.documentId} version=${queued.versionId}`,
  );
  return {
    success: true,
    documentId: queued.documentId,
    versionId: queued.versionId,
    status: "PROCESSING",
  };
}

export interface ExtractionWork {
  storageKey: string;
}

export async function claimExtractionWork(
  userId: string,
  documentId: string,
  versionId: string,
  force: boolean,
): Promise<ExtractionWork | null> {
  return withUserContext(userId, async (tx) => {
    const document = await tx.document.findFirst({
      where: { id: documentId, userId },
      include: { activeVersion: true },
    });
    if (!document || document.status === "DELETING" || !document.activeVersion) {
      return null;
    }
    if (document.activeVersion.id !== versionId) {
      return null;
    }
    const extraction = await tx.documentExtraction.findUnique({ where: { versionId } });
    if (extraction?.status === "READY" && !force) {
      return null;
    }
    return { storageKey: document.activeVersion.storageKey };
  });
}

export async function saveSuccessfulExtraction(
  userId: string,
  documentId: string,
  versionId: string,
  draft: DraftDocument,
): Promise<void> {
  await withUserContext(userId, async (tx) => {
    const document = await tx.document.findFirst({
      where: { id: documentId, userId },
      select: { activeVersionId: true },
    });
    if (!document || document.activeVersionId !== versionId) {
      return;
    }

    const extraction = await tx.documentExtraction.upsert({
      where: { versionId },
      create: {
        userId,
        documentId,
        versionId,
        status: "READY",
        extractionMethod: draft.extractionMethod,
        totalPages: draft.totalPages,
        title: draft.metadata.title,
        author: draft.metadata.author,
        creationDate: draft.metadata.creationDate,
        errorMessage: draft.errorMessage,
      },
      update: {
        status: "READY",
        extractionMethod: draft.extractionMethod,
        totalPages: draft.totalPages,
        title: draft.metadata.title,
        author: draft.metadata.author,
        creationDate: draft.metadata.creationDate,
        errorMessage: draft.errorMessage,
      },
    });

    await tx.extractedPage.deleteMany({ where: { extractionId: extraction.id } });
    for (const page of draft.pages) {
      await insertPage(tx, extraction.id, page);
    }

    await tx.documentVersion.update({
      where: { id: versionId },
      data: { status: "READY" },
    });
    await tx.document.update({
      where: { id: documentId },
      data: { status: "READY", errorMessage: draft.errorMessage },
    });
  });
}

async function insertPage(
  tx: Prisma.TransactionClient,
  extractionId: string,
  page: DraftPage,
): Promise<void> {
  await tx.extractedPage.create({
    data: {
      extractionId,
      pageNumber: page.pageNumber,
      text: page.text,
      headings: asJson(page.headings),
      paragraphs: asJson(page.paragraphs),
      lists: asJson(page.lists),
      extractionMethod: page.extractionMethod,
      ocrError: page.ocrError,
      tables: {
        create: page.tables.map((table, tableIndex) => ({
          pageNumber: page.pageNumber,
          tableIndex,
          headers: asJson(table.headers),
          rows: asJson(table.rows),
        })),
      },
    },
  });
}

export async function saveFailedExtraction(
  userId: string,
  documentId: string,
  versionId: string,
  message: string,
): Promise<void> {
  const safeMessage = message.slice(0, 500);
  try {
    await withUserContext(userId, async (tx) => {
      const document = await tx.document.findFirst({
        where: { id: documentId, userId },
        select: { id: true, activeVersionId: true },
      });
      if (!document) {
        return;
      }
      await tx.documentExtraction.upsert({
        where: { versionId },
        create: {
          userId,
          documentId,
          versionId,
          status: "FAILED",
          errorMessage: safeMessage,
        },
        update: { status: "FAILED", errorMessage: safeMessage },
      });
      if (document.activeVersionId === versionId) {
        await tx.documentVersion.update({
          where: { id: versionId },
          data: { status: "FAILED" },
        });
        await tx.document.update({
          where: { id: documentId },
          data: { status: "FAILED", errorMessage: safeMessage },
        });
      }
    });
  } catch (error) {
    console.error(
      `Could not record extraction failure document=${documentId} code=${error instanceof Error ? error.name : "Error"}`,
    );
  }
}

export async function getExtractedContent(
  userId: string,
  documentId: string,
): Promise<ExtractedDocument> {
  const extraction = await withUserContext(userId, async (tx) => {
    const document = await tx.document.findFirst({
      where: { id: documentId, userId },
      select: { activeVersionId: true },
    });
    if (!document?.activeVersionId) {
      return null;
    }
    return tx.documentExtraction.findFirst({
      where: { documentId, versionId: document.activeVersionId, userId },
      include: extractionInclude,
    });
  });
  if (!extraction) {
    throw new HttpError(404, "Extracted content not found");
  }
  return toExtractedDocument(extraction);
}

export async function getExtractedPage(
  userId: string,
  documentId: string,
  pageNumber: number,
): Promise<ExtractedPageSummary> {
  const extraction = await getExtractedContent(userId, documentId);
  if (extraction.status !== "READY") {
    throw new HttpError(409, "Extracted content is not ready");
  }
  const page = extraction.pages.find((item) => item.pageNumber === pageNumber);
  if (!page) {
    throw new HttpError(404, "Page not found");
  }
  return page;
}

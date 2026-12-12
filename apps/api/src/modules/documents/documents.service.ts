import { createReadStream } from "node:fs";
import { randomUUID } from "node:crypto";
import type {
  ChunkSummary,
  DocumentListResponse,
  DocumentPagination,
  DocumentStatusName,
  DocumentSummary,
  DocumentVersionStatusName,
  DocumentVersionSummary,
  UploadedDocument,
} from "@virallens/shared";
import { Prisma } from "../../generated/prisma/client.js";
import { env } from "../../config/env.js";
import { withUserContext } from "../../db/user-context.js";
import { HttpError } from "../../middleware/error-handler.js";
import { getObjectStorage } from "../../storage/index.js";
import type { StoredObject } from "../../storage/object-storage.js";
import { documentStorageKey } from "../../storage/storage-key.js";
import {
  requireOwnedChunk,
  requireOwnedDocument,
  requireOwnedDocumentVersion,
} from "../../utils/ownership.js";
import {
  checksumFile,
  inspectPdf,
  sanitizeFilename,
  titleFromFilename,
} from "./pdf-file.js";
import type { ListDocumentsQuery } from "./documents.validation.js";

interface UploadFile {
  path: string;
  size: number;
  mimetype: string;
  originalname: string;
}

interface InsertUploadedDocumentInput {
  userId: string;
  documentId: string;
  filename: string;
  title: string;
  size: number;
  checksum: string;
  storageKey: string;
}

export interface DocumentDownload {
  filename: string;
  stored: StoredObject;
}

function toDocumentSummary(document: {
  id: string;
  title: string;
  originalFileName: string;
  mimeType: string;
  fileSize: bigint;
  checksum: string;
  activeVersionId: string | null;
  status: DocumentStatusName;
  errorMessage: string | null;
  createdAt: Date;
  updatedAt: Date;
}): DocumentSummary {
  return {
    id: document.id,
    title: document.title,
    originalFileName: document.originalFileName,
    mimeType: document.mimeType,
    fileSize: document.fileSize.toString(),
    checksum: document.checksum,
    activeVersionId: document.activeVersionId,
    status: document.status,
    errorMessage: document.errorMessage,
    createdAt: document.createdAt.toISOString(),
    updatedAt: document.updatedAt.toISOString(),
  };
}

function toVersionSummary(version: {
  id: string;
  documentId: string;
  versionNumber: number;
  status: DocumentVersionStatusName;
  createdAt: Date;
}): DocumentVersionSummary {
  return {
    id: version.id,
    documentId: version.documentId,
    versionNumber: version.versionNumber,
    status: version.status,
    createdAt: version.createdAt.toISOString(),
  };
}

function toChunkSummary(chunk: {
  id: string;
  versionId: string;
  parentId: string | null;
  content: string;
  pageNumber: number;
  chunkIndex: number;
  sectionTitle: string | null;
  tokenCount: number | null;
  createdAt: Date;
}): ChunkSummary {
  return {
    id: chunk.id,
    versionId: chunk.versionId,
    parentId: chunk.parentId,
    content: chunk.content,
    pageNumber: chunk.pageNumber,
    chunkIndex: chunk.chunkIndex,
    sectionTitle: chunk.sectionTitle,
    tokenCount: chunk.tokenCount,
    createdAt: chunk.createdAt.toISOString(),
  };
}

function isChecksumConflict(error: unknown): boolean {
  if (
    !(error instanceof Prisma.PrismaClientKnownRequestError) ||
    error.code !== "P2002"
  ) {
    return false;
  }
  const target = error.meta?.target;
  const text = Array.isArray(target) ? target.join(",") : String(target ?? "");
  return text.includes("checksum");
}

async function insertUploadedDocument(
  input: InsertUploadedDocumentInput,
): Promise<UploadedDocument> {
  return withUserContext(input.userId, async (tx) => {
    const created = await tx.document.create({
      data: {
        id: input.documentId,
        userId: input.userId,
        title: input.title,
        originalFileName: input.filename,
        mimeType: "application/pdf",
        fileSize: BigInt(input.size),
        checksum: input.checksum,
        status: "UPLOADED",
        versions: {
          create: {
            versionNumber: 1,
            storageKey: input.storageKey,
            checksum: input.checksum,
            // The object is stored. Extraction is queued by POST /documents/:id/process,
            // not inside this request.
            status: "PROCESSING",
          },
        },
      },
      include: { versions: true },
    });

    const version = created.versions[0];
    if (!version) {
      throw new Error("Document version was not created");
    }

    const updated = await tx.document.update({
      where: { id: created.id },
      data: { activeVersionId: version.id },
    });

    return {
      id: updated.id,
      filename: updated.originalFileName,
      size: input.size,
      checksum: updated.checksum,
      status: "UPLOADED",
      createdAt: updated.createdAt.toISOString(),
    };
  });
}

let insertUploadedDocumentImpl = insertUploadedDocument;

export function setDocumentInsertForTests(
  insert: ((input: InsertUploadedDocumentInput) => Promise<UploadedDocument>) | null,
): void {
  if (process.env.NODE_ENV !== "test") {
    throw new Error("Document insert test hook is unavailable");
  }
  insertUploadedDocumentImpl = insert ?? insertUploadedDocument;
}

async function removeStoredObject(storageKey: string): Promise<void> {
  try {
    await getObjectStorage().deleteFile(storageKey);
  } catch (error) {
    console.error(
      `Failed to remove stored object after a database error: ${storageKey} (${error instanceof Error ? error.name : "Error"})`,
    );
  }
}

export async function uploadUserDocument(
  userId: string,
  file: UploadFile,
): Promise<UploadedDocument> {
  if (file.mimetype.toLowerCase() !== "application/pdf") {
    throw new HttpError(400, "Only PDF files can be uploaded");
  }
  if (file.size > env.MAX_FILE_SIZE_BYTES) {
    throw new HttpError(413, `File exceeds the ${env.MAX_FILE_SIZE_MB} MB limit`);
  }

  await inspectPdf(file.path, file.size);
  const checksum = await checksumFile(file.path);
  const duplicate = await withUserContext(userId, (tx) =>
    tx.document.findFirst({
      where: { userId, checksum },
      select: { id: true },
    }),
  );
  if (duplicate) {
    throw new HttpError(409, "A document with this file already exists");
  }

  const filename = sanitizeFilename(file.originalname);
  const documentId = randomUUID();
  const storageKey = documentStorageKey(userId, documentId);
  const stream = createReadStream(file.path);

  try {
    await getObjectStorage().uploadFile(storageKey, stream, file.size, "application/pdf");
  } catch (error) {
    stream.destroy();
    if (error instanceof HttpError) {
      throw error;
    }
    console.error(error instanceof Error ? error.name : "storage upload failed");
    throw new HttpError(500, "Internal server error");
  }

  try {
    return await insertUploadedDocumentImpl({
      userId,
      documentId,
      filename,
      title: titleFromFilename(filename),
      size: file.size,
      checksum,
      storageKey,
    });
  } catch (error) {
    await removeStoredObject(storageKey);
    if (error instanceof HttpError) {
      throw error;
    }
    if (isChecksumConflict(error)) {
      throw new HttpError(409, "A document with this file already exists");
    }
    console.error(error instanceof Error ? error.name : "document insert failed");
    throw new HttpError(500, "Internal server error");
  }
}

export async function listDocuments(
  userId: string,
  query: ListDocumentsQuery,
): Promise<Pick<DocumentListResponse, "documents" | "pagination">> {
  const where = {
    userId,
    ...(query.status ? { status: query.status } : {}),
  };
  const pagination: DocumentPagination = {
    page: query.page,
    pageSize: query.pageSize,
    total: 0,
  };

  const page = await withUserContext(userId, async (tx) => {
    const [documents, total] = await Promise.all([
      tx.document.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      tx.document.count({ where }),
    ]);
    return { documents, total };
  });

  pagination.total = page.total;
  return {
    documents: page.documents.map(toDocumentSummary),
    pagination,
  };
}

export async function getDocument(
  userId: string,
  documentId: string,
): Promise<DocumentSummary> {
  const document = await requireOwnedDocument(userId, documentId);
  return toDocumentSummary(document);
}

export async function openDocumentDownload(
  userId: string,
  documentId: string,
  rangeHeader: string | undefined,
): Promise<DocumentDownload> {
  const located = await withUserContext(userId, async (tx) => {
    const document = await tx.document.findFirst({
      where: { id: documentId, userId },
      include: { versions: { orderBy: { versionNumber: "desc" } } },
    });
    if (!document || document.status === "DELETING") {
      return null;
    }

    const version =
      document.versions.find((item) => item.id === document.activeVersionId) ??
      document.versions[0];
    if (!version) {
      return null;
    }

    return {
      filename: document.originalFileName,
      storageKey: version.storageKey,
    };
  });

  if (!located) {
    throw new HttpError(404, "Document not found");
  }

  const stored = await getObjectStorage().getFile(located.storageKey, rangeHeader);
  return { filename: located.filename, stored };
}

export async function deleteDocument(userId: string, documentId: string): Promise<void> {
  const keys = await withUserContext(userId, async (tx) => {
    const document = await tx.document.findFirst({
      where: { id: documentId, userId },
      include: { versions: true },
    });
    if (!document) {
      throw new HttpError(404, "Document not found");
    }

    if (document.status !== "DELETING") {
      await tx.document.update({
        where: { id: document.id },
        data: { status: "DELETING" },
      });
    }

    return document.versions.map((version) => version.storageKey);
  });

  let storageFailed = false;
  for (const key of keys) {
    try {
      await getObjectStorage().deleteFile(key);
    } catch (error) {
      storageFailed = true;
      console.error(error instanceof Error ? error.name : "storage delete failed");
    }
  }

  if (storageFailed) {
    await withUserContext(userId, (tx) =>
      tx.document.update({
        where: { id: documentId },
        data: { errorMessage: "Storage cleanup is still pending. Retry deletion." },
      }),
    );
    throw new HttpError(500, "The document could not be deleted. Retry the request.");
  }

  await withUserContext(userId, (tx) =>
    tx.document.delete({
      where: { id: documentId },
    }),
  );
}

export async function getDocumentVersion(
  userId: string,
  documentId: string,
  versionId: string,
): Promise<DocumentVersionSummary> {
  const version = await requireOwnedDocumentVersion(userId, documentId, versionId);
  return toVersionSummary(version);
}

export async function getChunk(
  userId: string,
  documentId: string,
  versionId: string,
  chunkId: string,
): Promise<ChunkSummary> {
  const chunk = await requireOwnedChunk(userId, documentId, versionId, chunkId);
  return toChunkSummary(chunk);
}

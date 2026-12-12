import type {
  ChunkSummary,
  DocumentStatusName,
  DocumentSummary,
  DocumentVersionStatusName,
  DocumentVersionSummary,
} from "@virallens/shared";
import { withUserContext } from "../../db/user-context.js";
import {
  requireOwnedChunk,
  requireOwnedDocument,
  requireOwnedDocumentVersion,
} from "../../utils/ownership.js";

function toDocumentSummary(document: {
  id: string;
  title: string;
  originalFileName: string;
  mimeType: string;
  fileSize: bigint;
  checksum: string;
  activeVersionId: string | null;
  status: DocumentStatusName;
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

export async function listDocuments(userId: string): Promise<DocumentSummary[]> {
  const documents = await withUserContext(userId, (tx) =>
    tx.document.findMany({
      where: { userId },
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    }),
  );

  return documents.map(toDocumentSummary);
}

export async function getDocument(userId: string, documentId: string): Promise<DocumentSummary> {
  const document = await requireOwnedDocument(userId, documentId);
  return toDocumentSummary(document);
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

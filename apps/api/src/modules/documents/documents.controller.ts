import type {
  ChunkResponse,
  DocumentDeleteResponse,
  DocumentListResponse,
  DocumentResponse,
  DocumentUploadResponse,
  DocumentVersionResponse,
} from "@virallens/shared";
import type { Request, Response } from "express";
import { HttpError } from "../../middleware/error-handler.js";
import { getAuthUser } from "../../middleware/require-auth.js";
import { routeParam } from "../../middleware/validate-request.js";
import {
  deleteDocument,
  getChunk,
  getDocument,
  getDocumentVersion,
  listDocuments,
  openDocumentDownload,
  uploadUserDocument,
} from "./documents.service.js";
import { listDocumentsQuerySchema } from "./documents.validation.js";
import { discardUploadedTempFile } from "./upload.middleware.js";

function singleHeader(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) {
    return value[0];
  }
  return value;
}

function contentDisposition(filename: string): string {
  const ascii = filename.replace(/[^\x20-\x7E]/g, "_").replace(/["\\]/g, "_");
  return `inline; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
}

export async function uploadDocumentHandler(request: Request, response: Response): Promise<void> {
  const file = request.file;
  if (!file) {
    throw new HttpError(400, "A PDF file is required");
  }

  try {
    const document = await uploadUserDocument(getAuthUser(request).id, {
      path: file.path,
      size: file.size,
      mimetype: file.mimetype,
      originalname: file.originalname,
    });
    const body: DocumentUploadResponse = {
      success: true,
      document,
    };
    response.status(201).json(body);
  } finally {
    await discardUploadedTempFile(request);
  }
}

export async function listDocumentsHandler(request: Request, response: Response): Promise<void> {
  const parsed = listDocumentsQuerySchema.safeParse(request.query);
  if (!parsed.success) {
    throw parsed.error;
  }

  const result = await listDocuments(getAuthUser(request).id, parsed.data);
  const body: DocumentListResponse = {
    success: true,
    documents: result.documents,
    pagination: result.pagination,
  };
  response.status(200).json(body);
}

export async function getDocumentHandler(request: Request, response: Response): Promise<void> {
  const document = await getDocument(getAuthUser(request).id, routeParam(request.params.id));
  const body: DocumentResponse = {
    success: true,
    document,
  };
  response.status(200).json(body);
}

export async function downloadDocumentHandler(request: Request, response: Response): Promise<void> {
  const download = await openDocumentDownload(
    getAuthUser(request).id,
    routeParam(request.params.id),
    singleHeader(request.headers.range),
  );

  response.status(download.stored.statusCode);
  response.setHeader("Content-Type", "application/pdf");
  response.setHeader("X-Content-Type-Options", "nosniff");
  response.setHeader("Content-Length", String(download.stored.contentLength));
  response.setHeader("Accept-Ranges", "bytes");
  response.setHeader("Cache-Control", "private, no-store");
  response.setHeader("Content-Disposition", contentDisposition(download.filename));
  if (download.stored.contentRange) {
    response.setHeader("Content-Range", download.stored.contentRange);
  }

  if (request.method === "HEAD") {
    download.stored.stream.destroy();
    response.end();
    return;
  }

  download.stored.stream.on("error", () => {
    if (!response.headersSent) {
      response.status(500).end();
      return;
    }
    response.destroy();
  });
  download.stored.stream.pipe(response);
}

export async function deleteDocumentHandler(request: Request, response: Response): Promise<void> {
  await deleteDocument(getAuthUser(request).id, routeParam(request.params.id));
  const body: DocumentDeleteResponse = { success: true };
  response.status(200).json(body);
}

export async function getDocumentVersionHandler(request: Request, response: Response): Promise<void> {
  const version = await getDocumentVersion(
    getAuthUser(request).id,
    routeParam(request.params.id),
    routeParam(request.params.versionId),
  );
  const body: DocumentVersionResponse = {
    success: true,
    version,
  };
  response.status(200).json(body);
}

export async function getChunkHandler(request: Request, response: Response): Promise<void> {
  const chunk = await getChunk(
    getAuthUser(request).id,
    routeParam(request.params.id),
    routeParam(request.params.versionId),
    routeParam(request.params.chunkId),
  );
  const body: ChunkResponse = {
    success: true,
    chunk,
  };
  response.status(200).json(body);
}

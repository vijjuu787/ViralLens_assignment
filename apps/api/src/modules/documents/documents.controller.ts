import type { ChunkResponse, DocumentListResponse, DocumentResponse, DocumentVersionResponse } from "@virallens/shared";
import type { Request, Response } from "express";
import { routeParam } from "../../middleware/validate-request.js";
import { getAuthUser } from "../../middleware/require-auth.js";
import { getChunk, getDocument, getDocumentVersion, listDocuments } from "./documents.service.js";

export async function listDocumentsHandler(request: Request, response: Response): Promise<void> {
  const documents = await listDocuments(getAuthUser(request).id);
  const body: DocumentListResponse = {
    success: true,
    documents,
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

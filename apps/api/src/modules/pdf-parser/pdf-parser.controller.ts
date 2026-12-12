import type {
  ExtractedContentResponse,
  ExtractedPageResponse,
  ProcessDocumentResponse,
} from "@virallens/shared";
import type { Request, Response } from "express";
import { HttpError } from "../../middleware/error-handler.js";
import { getAuthUser } from "../../middleware/require-auth.js";
import { routeParam } from "../../middleware/validate-request.js";
import {
  getExtractedContent,
  getExtractedPage,
  requestDocumentProcessing,
} from "./pdf-parser.service.js";
import { processDocumentSchema } from "./pdf-parser.validation.js";

function pageNumberParam(value: unknown): number {
  const raw = Array.isArray(value) ? value[0] : value;
  const pageNumber = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isInteger(pageNumber) || pageNumber < 1) {
    throw new HttpError(400, "Validation failed");
  }
  return pageNumber;
}

export async function processDocumentHandler(
  request: Request,
  response: Response,
): Promise<void> {
  const parsed = processDocumentSchema.safeParse(request.body ?? {});
  if (!parsed.success) {
    throw parsed.error;
  }
  const body: ProcessDocumentResponse = await requestDocumentProcessing(
    getAuthUser(request).id,
    routeParam(request.params.id),
    parsed.data.force === true,
  );
  response.status(202).json(body);
}

export async function getExtractedContentHandler(
  request: Request,
  response: Response,
): Promise<void> {
  const extraction = await getExtractedContent(
    getAuthUser(request).id,
    routeParam(request.params.id),
  );
  const body: ExtractedContentResponse = { success: true, extraction };
  response.status(200).json(body);
}

export async function getExtractedPageHandler(
  request: Request,
  response: Response,
): Promise<void> {
  const page = await getExtractedPage(
    getAuthUser(request).id,
    routeParam(request.params.id),
    pageNumberParam(request.params.pageNumber),
  );
  const body: ExtractedPageResponse = { success: true, page };
  response.status(200).json(body);
}

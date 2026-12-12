import { Router } from "express";
import { validateParams } from "../../middleware/validate-request.js";
import { asyncHandler } from "../../utils/async-handler.js";
import { documentParamsSchema } from "../documents/documents.validation.js";
import {
  getExtractedContentHandler,
  getExtractedPageHandler,
  processDocumentHandler,
} from "./pdf-parser.controller.js";
import { extractedPageParamsSchema } from "./pdf-parser.validation.js";

export function registerPdfParserRoutes(router: Router): void {
  router.post(
    "/:id/process",
    validateParams(documentParamsSchema),
    asyncHandler(processDocumentHandler),
  );
  router.get(
    "/:id/extracted-content",
    validateParams(documentParamsSchema),
    asyncHandler(getExtractedContentHandler),
  );
  router.get(
    "/:id/pages/:pageNumber",
    validateParams(extractedPageParamsSchema),
    asyncHandler(getExtractedPageHandler),
  );
}

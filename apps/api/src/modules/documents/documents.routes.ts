import { Router } from "express";
import { uploadRateLimit } from "../../middleware/rate-limit.js";
import { requireAuth } from "../../middleware/require-auth.js";
import { validateParams } from "../../middleware/validate-request.js";
import { asyncHandler } from "../../utils/async-handler.js";
import {
  deleteDocumentHandler,
  downloadDocumentHandler,
  getChunkHandler,
  getDocumentHandler,
  getDocumentVersionHandler,
  listDocumentsHandler,
  uploadDocumentHandler,
} from "./documents.controller.js";
import { registerPdfParserRoutes } from "../pdf-parser/pdf-parser.routes.js";
import {
  chunkParamsSchema,
  documentParamsSchema,
  versionParamsSchema,
} from "./documents.validation.js";
import { handlePdfUpload } from "./upload.middleware.js";

export const documentsRouter = Router();

documentsRouter.use(requireAuth);
documentsRouter.post(
  "/upload",
  uploadRateLimit,
  handlePdfUpload,
  asyncHandler(uploadDocumentHandler),
);
documentsRouter.get("/", asyncHandler(listDocumentsHandler));
documentsRouter.head(
  "/:id/download",
  validateParams(documentParamsSchema),
  asyncHandler(downloadDocumentHandler),
);
documentsRouter.get(
  "/:id/download",
  validateParams(documentParamsSchema),
  asyncHandler(downloadDocumentHandler),
);
documentsRouter.delete(
  "/:id",
  validateParams(documentParamsSchema),
  asyncHandler(deleteDocumentHandler),
);
documentsRouter.get(
  "/:id/versions/:versionId/chunks/:chunkId",
  validateParams(chunkParamsSchema),
  asyncHandler(getChunkHandler),
);
documentsRouter.get(
  "/:id/versions/:versionId",
  validateParams(versionParamsSchema),
  asyncHandler(getDocumentVersionHandler),
);
registerPdfParserRoutes(documentsRouter);
documentsRouter.get(
  "/:id",
  validateParams(documentParamsSchema),
  asyncHandler(getDocumentHandler),
);

import { z } from "zod";

export const processDocumentSchema = z.object({
  force: z.boolean().optional(),
});

export const extractedPageParamsSchema = z.object({
  id: z.uuid(),
  pageNumber: z.coerce.number().int().positive(),
});

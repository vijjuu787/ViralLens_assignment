import { z } from "zod";

export const documentStatusSchema = z.enum([
  "UPLOADED",
  "QUEUED",
  "PROCESSING",
  "READY",
  "COMPLETED",
  "FAILED",
  "DELETING",
]);

export const documentParamsSchema = z.object({
  id: z.uuid(),
});

export const listDocumentsQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  pageSize: z.coerce.number().int().positive().max(100).default(50),
  status: documentStatusSchema.optional(),
});

export type ListDocumentsQuery = z.infer<typeof listDocumentsQuerySchema>;

export const versionParamsSchema = z.object({
  id: z.uuid(),
  versionId: z.uuid(),
});

export const chunkParamsSchema = z.object({
  id: z.uuid(),
  versionId: z.uuid(),
  chunkId: z.uuid(),
});

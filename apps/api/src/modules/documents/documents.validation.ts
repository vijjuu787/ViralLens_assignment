import { z } from "zod";

export const documentParamsSchema = z.object({
  id: z.uuid(),
});

export const versionParamsSchema = z.object({
  id: z.uuid(),
  versionId: z.uuid(),
});

export const chunkParamsSchema = z.object({
  id: z.uuid(),
  versionId: z.uuid(),
  chunkId: z.uuid(),
});

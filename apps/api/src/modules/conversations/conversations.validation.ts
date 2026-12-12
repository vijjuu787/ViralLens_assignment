import { z } from "zod";

export const conversationParamsSchema = z.object({
  id: z.uuid(),
});

export const messageParamsSchema = z.object({
  id: z.uuid(),
  messageId: z.uuid(),
});

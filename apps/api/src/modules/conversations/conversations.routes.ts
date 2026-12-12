import { Router } from "express";
import { requireAuth } from "../../middleware/require-auth.js";
import { validateParams } from "../../middleware/validate-request.js";
import { asyncHandler } from "../../utils/async-handler.js";
import { getConversationHandler, getMessageHandler, listMessagesHandler } from "./conversations.controller.js";
import { conversationParamsSchema, messageParamsSchema } from "./conversations.validation.js";

export const conversationsRouter = Router();

conversationsRouter.use(requireAuth);
conversationsRouter.get("/:id/messages/:messageId", validateParams(messageParamsSchema), asyncHandler(getMessageHandler));
conversationsRouter.get("/:id/messages", validateParams(conversationParamsSchema), asyncHandler(listMessagesHandler));
conversationsRouter.get("/:id", validateParams(conversationParamsSchema), asyncHandler(getConversationHandler));

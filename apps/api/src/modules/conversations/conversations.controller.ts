import type { ConversationResponse, MessageListResponse, MessageResponse } from "@virallens/shared";
import type { Request, Response } from "express";
import { routeParam } from "../../middleware/validate-request.js";
import { getAuthUser } from "../../middleware/require-auth.js";
import { getConversation, getMessage, listMessages } from "./conversations.service.js";

export async function getConversationHandler(request: Request, response: Response): Promise<void> {
  const conversation = await getConversation(getAuthUser(request).id, routeParam(request.params.id));
  const body: ConversationResponse = {
    success: true,
    conversation,
  };
  response.status(200).json(body);
}

export async function listMessagesHandler(request: Request, response: Response): Promise<void> {
  const messages = await listMessages(getAuthUser(request).id, routeParam(request.params.id));
  const body: MessageListResponse = {
    success: true,
    messages,
  };
  response.status(200).json(body);
}

export async function getMessageHandler(request: Request, response: Response): Promise<void> {
  const message = await getMessage(
    getAuthUser(request).id,
    routeParam(request.params.id),
    routeParam(request.params.messageId),
  );
  const body: MessageResponse = {
    success: true,
    message,
  };
  response.status(200).json(body);
}

import type { ConversationSummary, MessageRoleName, MessageSummary } from "@virallens/shared";
import { withUserContext } from "../../db/user-context.js";
import { HttpError } from "../../middleware/error-handler.js";
import { requireOwnedConversation, requireOwnedMessage } from "../../utils/ownership.js";

function toConversationSummary(conversation: {
  id: string;
  title: string;
  createdAt: Date;
  updatedAt: Date;
}): ConversationSummary {
  return {
    id: conversation.id,
    title: conversation.title,
    createdAt: conversation.createdAt.toISOString(),
    updatedAt: conversation.updatedAt.toISOString(),
  };
}

function toMessageSummary(message: {
  id: string;
  role: MessageRoleName;
  content: string;
  createdAt: Date;
}): MessageSummary {
  return {
    id: message.id,
    role: message.role,
    content: message.content,
    createdAt: message.createdAt.toISOString(),
  };
}

export async function getConversation(userId: string, conversationId: string): Promise<ConversationSummary> {
  const conversation = await requireOwnedConversation(userId, conversationId);
  return toConversationSummary(conversation);
}

export async function listMessages(userId: string, conversationId: string): Promise<MessageSummary[]> {
  const messages = await withUserContext(userId, async (tx) => {
    const conversation = await tx.conversation.findFirst({
      where: { id: conversationId, userId },
      select: { id: true },
    });

    if (!conversation) {
      throw new HttpError(404, "Conversation not found");
    }

    return tx.message.findMany({
      where: { conversationId },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    });
  });

  return messages.map(toMessageSummary);
}

export async function getMessage(
  userId: string,
  conversationId: string,
  messageId: string,
): Promise<MessageSummary> {
  const message = await requireOwnedMessage(userId, conversationId, messageId);
  return toMessageSummary(message);
}

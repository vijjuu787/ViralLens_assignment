import { HttpError } from "../middleware/error-handler.js";
import { withUserContext } from "../db/user-context.js";

export async function requireOwnedDocument(userId: string, documentId: string) {
  return withUserContext(userId, async (tx) => {
    const document = await tx.document.findFirst({
      where: { id: documentId, userId },
    });

    if (!document) {
      throw new HttpError(404, "Document not found");
    }

    return document;
  });
}

export async function requireOwnedDocumentVersion(userId: string, documentId: string, versionId: string) {
  return withUserContext(userId, async (tx) => {
    const version = await tx.documentVersion.findFirst({
      where: {
        id: versionId,
        documentId,
        document: { userId },
      },
    });

    if (!version) {
      throw new HttpError(404, "Document version not found");
    }

    return version;
  });
}

export async function requireOwnedChunk(
  userId: string,
  documentId: string,
  versionId: string,
  chunkId: string,
) {
  return withUserContext(userId, async (tx) => {
    const chunk = await tx.chunk.findFirst({
      where: {
        id: chunkId,
        versionId,
        version: {
          documentId,
          document: { userId },
        },
      },
    });

    if (!chunk) {
      throw new HttpError(404, "Chunk not found");
    }

    return chunk;
  });
}

export async function requireOwnedConversation(userId: string, conversationId: string) {
  return withUserContext(userId, async (tx) => {
    const conversation = await tx.conversation.findFirst({
      where: { id: conversationId, userId },
    });

    if (!conversation) {
      throw new HttpError(404, "Conversation not found");
    }

    return conversation;
  });
}

export async function requireOwnedMessage(userId: string, conversationId: string, messageId: string) {
  return withUserContext(userId, async (tx) => {
    const message = await tx.message.findFirst({
      where: {
        id: messageId,
        conversationId,
        conversation: { userId },
      },
    });

    if (!message) {
      throw new HttpError(404, "Message not found");
    }

    return message;
  });
}

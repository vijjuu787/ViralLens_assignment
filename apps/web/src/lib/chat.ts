import type { ConversationSummary, MessageRoleName, MessageSummary } from "@virallens/shared";
import { z } from "zod";
import { api } from "@/lib/api/client";
import { missingEndpoints } from "@/lib/api/endpoints";
import { enrichError } from "@/lib/api/errors";
import { parseCitations, type Citation } from "@/lib/citations";

export const MAX_MESSAGE_LENGTH = 8000;

export const SUGGESTED_QUESTIONS = [
  "Summarize this document.",
  "What are the key findings?",
  "Explain the important terms.",
  "Find the financial figures in this document.",
];

export interface ChatMessage extends MessageSummary {
  citations: Citation[];
}

export interface ConversationListItem extends ConversationSummary {
  documentId: string | null;
  documentTitle: string | null;
  preview: string | null;
}

export interface SendMessageResult {
  message: ChatMessage;
  reply: ChatMessage | null;
}

const conversationIdSchema = z.uuid();

export function isConversationId(value: string): boolean {
  return conversationIdSchema.safeParse(value).success;
}

export async function listConversations(): Promise<ConversationListItem[]> {
  try {
    const response = await api.get<unknown>("/api/conversations");
    return parseConversationList(response.data);
  } catch (error) {
    throw enrichError(error, missingEndpoints.listConversations);
  }
}

export async function getConversation(conversationId: string): Promise<ConversationSummary> {
  const response = await api.get<unknown>(`/api/conversations/${conversationId}`);
  const conversation = readConversation(response.data);
  if (!conversation) {
    throw new Error("Unexpected conversation response");
  }
  return conversation;
}

export async function listMessages(conversationId: string): Promise<ChatMessage[]> {
  const response = await api.get<unknown>(`/api/conversations/${conversationId}/messages`);
  if (!response.data || typeof response.data !== "object" || !("messages" in response.data)) {
    throw new Error("Unexpected message list response");
  }
  const messages = (response.data as { messages: unknown }).messages;
  if (!Array.isArray(messages)) {
    throw new Error("Unexpected message list response");
  }
  return messages.map((message) => {
    const parsed = parseChatMessage(message);
    if (!parsed) {
      throw new Error("Unexpected message list response");
    }
    return parsed;
  });
}

export async function createConversation(input: {
  documentId: string;
  title?: string;
}): Promise<ConversationSummary> {
  try {
    const response = await api.post<unknown>("/api/conversations", input);
    const conversation = readConversation(response.data);
    if (!conversation) {
      throw new Error("Unexpected conversation response");
    }
    return conversation;
  } catch (error) {
    throw enrichError(error, missingEndpoints.createConversation);
  }
}

export async function deleteConversation(conversationId: string): Promise<void> {
  try {
    await api.delete(`/api/conversations/${conversationId}`);
  } catch (error) {
    throw enrichError(error, missingEndpoints.deleteConversation);
  }
}

export async function sendMessage(
  conversationId: string,
  input: { content: string; documentId?: string },
): Promise<SendMessageResult> {
  try {
    const response = await api.post<unknown>(`/api/conversations/${conversationId}/messages`, {
      content: input.content,
      ...(input.documentId ? { documentId: input.documentId } : {}),
    });
    return parseSendMessageResponse(response.data);
  } catch (error) {
    throw enrichError(error, missingEndpoints.sendMessage);
  }
}

export async function submitChatMessage(input: {
  conversationId: string | null;
  documentId: string | null;
  content: string;
}): Promise<{ conversationId: string; result: SendMessageResult }> {
  const content = input.content.trim();
  if (!content) {
    throw new Error("Enter a question before sending.");
  }
  if (content.length > MAX_MESSAGE_LENGTH) {
    throw new Error(`Messages must be ${MAX_MESSAGE_LENGTH} characters or fewer.`);
  }

  let conversationId = input.conversationId;
  if (!conversationId) {
    if (!input.documentId) {
      throw new Error("Choose a document before asking a question.");
    }
    const conversation = await createConversation({
      documentId: input.documentId,
      title: content.slice(0, 80),
    });
    conversationId = conversation.id;
  }

  const result = await sendMessage(conversationId, {
    content,
    documentId: input.documentId ?? undefined,
  });
  return { conversationId, result };
}

function parseConversationList(value: unknown): ConversationListItem[] {
  if (!value || typeof value !== "object" || !("conversations" in value)) {
    throw new Error("Unexpected conversation list response");
  }
  const conversations = (value as { conversations: unknown }).conversations;
  if (!Array.isArray(conversations)) {
    throw new Error("Unexpected conversation list response");
  }
  return conversations.map((item) => {
    const parsed = parseConversationListItem(item);
    if (!parsed) {
      throw new Error("Unexpected conversation list response");
    }
    return parsed;
  });
}

function parseConversationListItem(value: unknown): ConversationListItem | null {
  const conversation = readConversationFields(value);
  if (!conversation || !value || typeof value !== "object") {
    return null;
  }
  const raw = value as Record<string, unknown>;
  return {
    ...conversation,
    documentId: typeof raw.documentId === "string" ? raw.documentId : null,
    documentTitle: typeof raw.documentTitle === "string" ? raw.documentTitle : null,
    preview: typeof raw.preview === "string" ? raw.preview : null,
  };
}

function readConversation(value: unknown): ConversationSummary | null {
  if (!value || typeof value !== "object" || !("conversation" in value)) {
    return readConversationFields(value);
  }
  return readConversationFields((value as { conversation: unknown }).conversation);
}

function readConversationFields(value: unknown): ConversationSummary | null {
  if (!value || typeof value !== "object") {
    return null;
  }
  const raw = value as Record<string, unknown>;
  if (
    typeof raw.id !== "string" ||
    typeof raw.title !== "string" ||
    typeof raw.createdAt !== "string" ||
    typeof raw.updatedAt !== "string"
  ) {
    return null;
  }
  return {
    id: raw.id,
    title: raw.title,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

function parseChatMessage(value: unknown): ChatMessage | null {
  if (!value || typeof value !== "object") {
    return null;
  }
  const raw = value as Record<string, unknown>;
  if (
    typeof raw.id !== "string" ||
    (raw.role !== "USER" && raw.role !== "ASSISTANT") ||
    typeof raw.content !== "string" ||
    typeof raw.createdAt !== "string"
  ) {
    return null;
  }
  const role: MessageRoleName = raw.role;
  return {
    id: raw.id,
    role,
    content: raw.content,
    createdAt: raw.createdAt,
    citations: parseCitations(raw.citations),
  };
}

function parseSendMessageResponse(value: unknown): SendMessageResult {
  if (!value || typeof value !== "object" || !("message" in value)) {
    throw new Error("Unexpected message response");
  }
  const raw = value as { message: unknown; reply?: unknown };
  const message = parseChatMessage(raw.message);
  if (!message) {
    throw new Error("Unexpected message response");
  }
  const reply = raw.reply === undefined ? null : parseChatMessage(raw.reply);
  if (raw.reply !== undefined && !reply) {
    throw new Error("Unexpected message response");
  }
  return { message, reply };
}

/**
 * Contracts for product actions the API does not implement yet.
 * Callers still hit these routes. A 404 becomes MissingEndpointError.
 */
export interface EndpointContract {
  method: "GET" | "POST" | "DELETE";
  path: string;
  detail: string;
}

export const missingEndpoints = {
  uploadDocument: {
    method: "POST",
    path: "/api/documents/upload",
    detail:
      "Multipart form with a file field (application/pdf, 25 MB max). Response: { success: true, document: { id, filename, size, checksum, status, createdAt } }.",
  },
  deleteDocument: {
    method: "DELETE",
    path: "/api/documents/:id",
    detail: "Response: { success: true }. 404 when the document is not owned by the signed-in user.",
  },
  documentFile: {
    method: "GET",
    path: "/api/documents/:id/download",
    detail:
      "Authenticated PDF bytes with Range support. Do not return storage keys. HEAD should answer before the viewer streams the file.",
  },
  listConversations: {
    method: "GET",
    path: "/api/conversations",
    detail:
      "Response: { success: true, conversations: Conversation[] }. Optional fields: documentId, documentTitle, preview. There is no list route today; only GET /api/conversations/:id exists.",
  },
  createConversation: {
    method: "POST",
    path: "/api/conversations",
    detail:
      "Body: { documentId: string, title?: string }. Response: { success: true, conversation: ConversationSummary }.",
  },
  deleteConversation: {
    method: "DELETE",
    path: "/api/conversations/:id",
    detail: "Response: { success: true }. 404 when the conversation is not owned by the signed-in user.",
  },
  sendMessage: {
    method: "POST",
    path: "/api/conversations/:id/messages",
    detail:
      "Body: { content: string, documentId?: string }. Response: { success: true, message: MessageSummary, reply?: MessageSummary & { citations?: Citation[] } }. Streaming is not available.",
  },
} as const satisfies Record<string, EndpointContract>;

export const APP_NAME = "ViralLens";

export interface HealthResponse {
  success: true;
  message: string;
  timestamp: string;
}

export interface ApiValidationIssue {
  path: string;
  message: string;
}

export interface ApiErrorResponse {
  success: false;
  message: string;
  issues?: ApiValidationIssue[];
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
}

export interface AuthSuccessResponse {
  success: true;
  user: AuthUser;
}

export interface LogoutResponse {
  success: true;
  message: string;
}

export interface ProtectedTestResponse {
  success: true;
  message: string;
  userId: string;
}

export type DocumentStatusName = "UPLOADED" | "PROCESSING" | "READY" | "FAILED" | "DELETING";

export interface DocumentSummary {
  id: string;
  title: string;
  originalFileName: string;
  mimeType: string;
  fileSize: string;
  checksum: string;
  activeVersionId: string | null;
  status: DocumentStatusName;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentListResponse {
  success: true;
  documents: DocumentSummary[];
}

export interface DocumentResponse {
  success: true;
  document: DocumentSummary;
}

export type DocumentVersionStatusName = "PROCESSING" | "READY" | "FAILED" | "SUPERSEDED";

export interface DocumentVersionSummary {
  id: string;
  documentId: string;
  versionNumber: number;
  status: DocumentVersionStatusName;
  createdAt: string;
}

export interface DocumentVersionResponse {
  success: true;
  version: DocumentVersionSummary;
}

export interface ChunkSummary {
  id: string;
  versionId: string;
  parentId: string | null;
  content: string;
  pageNumber: number;
  chunkIndex: number;
  sectionTitle: string | null;
  tokenCount: number | null;
  createdAt: string;
}

export interface ChunkResponse {
  success: true;
  chunk: ChunkSummary;
}

export interface ConversationSummary {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
}

export interface ConversationResponse {
  success: true;
  conversation: ConversationSummary;
}

export type MessageRoleName = "USER" | "ASSISTANT";

export interface MessageSummary {
  id: string;
  role: MessageRoleName;
  content: string;
  createdAt: string;
}

export interface MessageResponse {
  success: true;
  message: MessageSummary;
}

export interface MessageListResponse {
  success: true;
  messages: MessageSummary[];
}

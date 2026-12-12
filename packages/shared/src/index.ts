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

export type DocumentStatusName =
  | "UPLOADED"
  | "QUEUED"
  | "PROCESSING"
  | "READY"
  | "COMPLETED"
  | "FAILED"
  | "DELETING";

export interface DocumentSummary {
  id: string;
  title: string;
  originalFileName: string;
  mimeType: string;
  fileSize: string;
  checksum: string;
  activeVersionId: string | null;
  status: DocumentStatusName;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentPagination {
  page: number;
  pageSize: number;
  total: number;
}

export interface DocumentListResponse {
  success: true;
  documents: DocumentSummary[];
  pagination: DocumentPagination;
}

export interface UploadedDocument {
  id: string;
  filename: string;
  size: number;
  checksum: string;
  status: "UPLOADED";
  createdAt: string;
}

export interface DocumentUploadResponse {
  success: true;
  document: UploadedDocument;
}

export interface DocumentDeleteResponse {
  success: true;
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

export type ExtractionMethodName = "TEXT" | "OCR" | "MIXED";

export type PageExtractionMethodName = "TEXT" | "OCR";

export type ExtractionStatusName = "PROCESSING" | "READY" | "FAILED";

export interface ExtractedTableSummary {
  headers: string[];
  rows: string[][];
  pageNumber: number;
}

export interface ExtractedListSummary {
  ordered: boolean;
  items: string[];
}

export interface ExtractedPageSummary {
  pageNumber: number;
  text: string;
  headings: string[];
  paragraphs: string[];
  lists: ExtractedListSummary[];
  tables: ExtractedTableSummary[];
  extractionMethod: PageExtractionMethodName;
  ocrError: string | null;
}

export interface ExtractedDocumentMetadata {
  title: string | null;
  author: string | null;
  creationDate: string | null;
}

export interface ExtractedDocument {
  documentId: string;
  versionId: string;
  status: ExtractionStatusName;
  extractionMethod: ExtractionMethodName | null;
  totalPages: number;
  pages: ExtractedPageSummary[];
  metadata: ExtractedDocumentMetadata;
  errorMessage: string | null;
}

export interface ExtractedContentResponse {
  success: true;
  extraction: ExtractedDocument;
}

export interface ExtractedPageResponse {
  success: true;
  page: ExtractedPageSummary;
}

export interface ProcessDocumentResponse {
  success: true;
  documentId: string;
  versionId: string;
  status: "PROCESSING";
}

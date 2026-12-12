import type { DocumentListResponse, DocumentResponse, DocumentUploadResponse, UploadedDocument } from "@virallens/shared";
import { api } from "@/lib/api/client";
import { missingEndpoints } from "@/lib/api/endpoints";
import { enrichError } from "@/lib/api/errors";
import { toDocumentListItem, type DocumentListItem } from "@/lib/documents";

export function documentFilePath(documentId: string): string {
  return `/api/documents/${documentId}/download`;
}

export async function listDocuments(): Promise<DocumentListItem[]> {
  const response = await api.get<DocumentListResponse>("/api/documents", {
    params: { page: 1, pageSize: 100 },
  });
  return response.data.documents.map((document) => toDocumentListItem(document, document));
}

export async function getDocument(documentId: string): Promise<DocumentListItem> {
  const response = await api.get<DocumentResponse>(`/api/documents/${documentId}`);
  return toDocumentListItem(response.data.document, response.data.document);
}

export async function uploadDocument(
  file: File,
  options?: { onProgress?: (fraction: number) => void; signal?: AbortSignal },
): Promise<UploadedDocument> {
  const body = new FormData();
  body.append("file", file);

  try {
    const response = await api.post<DocumentUploadResponse>("/api/documents/upload", body, {
      signal: options?.signal,
      onUploadProgress: (event) => {
        if (!options?.onProgress || !event.total) {
          return;
        }
        options.onProgress(event.loaded / event.total);
      },
    });
    return response.data.document;
  } catch (error) {
    throw enrichError(error, missingEndpoints.uploadDocument);
  }
}

export async function deleteDocument(documentId: string): Promise<void> {
  try {
    await api.delete(`/api/documents/${documentId}`);
  } catch (error) {
    throw enrichError(error, missingEndpoints.deleteDocument);
  }
}

export async function probeDocumentFile(documentId: string): Promise<void> {
  try {
    await api.head(documentFilePath(documentId));
  } catch (error) {
    throw enrichError(error, missingEndpoints.documentFile);
  }
}

export async function downloadDocumentFile(documentId: string, fileName: string): Promise<void> {
  try {
    const response = await api.get<Blob>(documentFilePath(documentId), { responseType: "blob" });
    const url = URL.createObjectURL(response.data);
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName.endsWith(".pdf") ? fileName : `${fileName}.pdf`;
    link.click();
    URL.revokeObjectURL(url);
  } catch (error) {
    throw enrichError(error, missingEndpoints.documentFile);
  }
}

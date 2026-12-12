import type { DocumentStatusName, DocumentSummary } from "@virallens/shared";

export interface DocumentListItem extends DocumentSummary {
  pageCount: number | null;
  progress: number | null;
}

export type DocumentStatusFilter = "ALL" | DocumentStatusName;
export type DocumentSort = "newest" | "oldest";

export const DOCUMENT_STATUS_LABEL: Record<DocumentStatusName, string> = {
  UPLOADED: "Uploaded",
  QUEUED: "Queued",
  PROCESSING: "Processing",
  READY: "Completed",
  COMPLETED: "Completed",
  FAILED: "Failed",
  DELETING: "Deleting",
};

export const DOCUMENT_STATUSES = Object.keys(DOCUMENT_STATUS_LABEL) as DocumentStatusName[];

export function toDocumentListItem(document: DocumentSummary, extra?: unknown): DocumentListItem {
  const source = extra && typeof extra === "object" ? (extra as Record<string, unknown>) : {};
  return {
    ...document,
    pageCount: readPageCount(source.pageCount),
    progress: readProgress(source.progress),
  };
}

export function filterDocuments(
  documents: DocumentListItem[],
  options: { search: string; status: DocumentStatusFilter; sort: DocumentSort },
): DocumentListItem[] {
  const query = options.search.trim().toLowerCase();
  const filtered = documents.filter((document) => {
    if (options.status !== "ALL" && document.status !== options.status) {
      return false;
    }
    if (!query) {
      return true;
    }
    return (
      document.originalFileName.toLowerCase().includes(query) ||
      document.title.toLowerCase().includes(query)
    );
  });

  return filtered.sort((left, right) => {
    if (left.createdAt === right.createdAt) {
      return left.id < right.id ? -1 : 1;
    }
    const newestFirst = left.createdAt < right.createdAt ? 1 : -1;
    return options.sort === "newest" ? newestFirst : -newestFirst;
  });
}

export function documentStats(documents: DocumentListItem[]) {
  return {
    total: documents.length,
    processed: documents.filter((document) => document.status === "READY" || document.status === "COMPLETED")
      .length,
    processing: documents.filter(
      (document) => document.status === "PROCESSING" || document.status === "QUEUED",
    ).length,
  };
}

function readPageCount(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0) {
    return null;
  }
  return value;
}

function readProgress(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 100) {
    return null;
  }
  return value;
}

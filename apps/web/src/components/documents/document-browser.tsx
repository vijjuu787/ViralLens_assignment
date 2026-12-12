"use client";

import { MessageSquare, Trash2 } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { EmptyState, ErrorState } from "@/components/feedback";
import { StatusBadge } from "@/components/documents/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DOCUMENT_STATUSES,
  DOCUMENT_STATUS_LABEL,
  filterDocuments,
  type DocumentListItem,
  type DocumentSort,
  type DocumentStatusFilter,
} from "@/lib/documents";
import { formatFileSize, formatTimestamp } from "@/lib/format";

const PAGE_SIZE = 8;

export function DocumentBrowser({
  documents,
  isLoading,
  error,
  onRetry,
  onDelete,
  deletingId,
  deleteError,
}: {
  documents: DocumentListItem[];
  isLoading: boolean;
  error: unknown;
  onRetry: () => void;
  onDelete: (documentId: string) => void;
  deletingId: string | null;
  deleteError: unknown;
}) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<DocumentStatusFilter>("ALL");
  const [sort, setSort] = useState<DocumentSort>("newest");
  const [page, setPage] = useState(1);
  const [pendingDelete, setPendingDelete] = useState<DocumentListItem | null>(null);

  const filtered = useMemo(
    () => filterDocuments(documents, { search, status, sort }),
    [documents, search, sort, status],
  );
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const visible = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  if (isLoading) {
    return (
      <div className="flex flex-col gap-3" aria-busy="true" aria-live="polite">
        <div className="bg-muted h-9 rounded-lg" />
        <div className="bg-card h-48 rounded-xl border" />
        <p className="text-muted-foreground text-sm">Loading documents</p>
      </div>
    );
  }

  if (error) {
    return <ErrorState title="Could not load documents" error={error} onRetry={onRetry} />;
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(1);
          }}
          placeholder="Search documents"
          aria-label="Search documents"
        />
        <select
          className="border-input bg-background h-9 rounded-lg border px-3 text-sm"
          aria-label="Filter by status"
          value={status}
          onChange={(event) => {
            setStatus(event.target.value as DocumentStatusFilter);
            setPage(1);
          }}
        >
          <option value="ALL">All statuses</option>
          {DOCUMENT_STATUSES.map((item) => (
            <option key={item} value={item}>
              {DOCUMENT_STATUS_LABEL[item]}
            </option>
          ))}
        </select>
        <select
          className="border-input bg-background h-9 rounded-lg border px-3 text-sm"
          aria-label="Sort by upload date"
          value={sort}
          onChange={(event) => {
            setSort(event.target.value as DocumentSort);
            setPage(1);
          }}
        >
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
        </select>
      </div>
      {deleteError ? <ErrorState title="Could not delete the document" error={deleteError} /> : null}
      {documents.length === 0 ? (
        <EmptyState
          title="No documents yet"
          description="Upload a PDF to start your library. Processing status will appear here once a document exists."
        />
      ) : visible.length === 0 ? (
        <EmptyState
          title="No matching documents"
          description="Try a different name or status. Filters apply to the documents returned for your account."
        />
      ) : (
        <>
          <div className="bg-card hidden overflow-hidden rounded-xl border md:block">
            <table className="w-full text-left text-sm">
              <thead className="text-muted-foreground border-b text-xs">
                <tr>
                  <th className="px-4 py-3 font-medium">Name</th>
                  <th className="px-4 py-3 font-medium">Size</th>
                  <th className="px-4 py-3 font-medium">Uploaded</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Pages</th>
                  <th className="px-4 py-3 font-medium">Progress</th>
                  <th className="px-4 py-3 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((document) => (
                  <tr key={document.id} className="border-b last:border-b-0">
                    <td className="max-w-56 px-4 py-3">
                      <span className="block truncate font-medium">{document.originalFileName}</span>
                      <span className="text-muted-foreground block truncate text-xs">{document.title}</span>
                    </td>
                    <td className="text-muted-foreground px-4 py-3">{formatFileSize(document.fileSize)}</td>
                    <td className="text-muted-foreground px-4 py-3 whitespace-nowrap">
                      {formatTimestamp(document.createdAt)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={document.status} />
                    </td>
                    <td className="text-muted-foreground px-4 py-3">
                      {document.pageCount === null ? "—" : document.pageCount}
                    </td>
                    <td className="text-muted-foreground px-4 py-3">
                      {document.progress === null ? "—" : `${Math.round(document.progress)}%`}
                    </td>
                    <td className="px-4 py-3">
                      <DocumentActions
                        document={document}
                        deleting={deletingId === document.id}
                        onDelete={setPendingDelete}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="flex flex-col gap-3 md:hidden">
            {visible.map((document) => (
              <li key={document.id} className="bg-card flex flex-col gap-3 rounded-xl border p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{document.originalFileName}</p>
                    <p className="text-muted-foreground text-xs">
                      {formatFileSize(document.fileSize)} · {formatTimestamp(document.createdAt)}
                    </p>
                  </div>
                  <StatusBadge status={document.status} />
                </div>
                <p className="text-muted-foreground text-xs">
                  Pages {document.pageCount ?? "—"} · Progress{" "}
                  {document.progress === null ? "—" : `${Math.round(document.progress)}%`}
                </p>
                <DocumentActions
                  document={document}
                  deleting={deletingId === document.id}
                  onDelete={setPendingDelete}
                />
              </li>
            ))}
          </ul>
          <div className="text-muted-foreground flex items-center justify-between text-sm">
            <p>
              {filtered.length === 0
                ? "0 documents"
                : `${(currentPage - 1) * PAGE_SIZE + 1}–${Math.min(currentPage * PAGE_SIZE, filtered.length)} of ${filtered.length}`}
            </p>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={currentPage <= 1}
                onClick={() => {
                  setPage(currentPage - 1);
                }}
              >
                Previous
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={currentPage >= pageCount}
                onClick={() => {
                  setPage(currentPage + 1);
                }}
              >
                Next
              </Button>
            </div>
          </div>
        </>
      )}
      {pendingDelete ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-document-title"
            className="bg-card w-full max-w-md rounded-xl border p-5 shadow-lg"
          >
            <h2 id="delete-document-title" className="text-base font-medium">
              Delete this PDF?
            </h2>
            <p className="text-muted-foreground mt-2 text-sm leading-6">
              {pendingDelete.originalFileName} will be removed from your library and from private storage.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setPendingDelete(null);
                }}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="destructive"
                onClick={() => {
                  onDelete(pendingDelete.id);
                  setPendingDelete(null);
                }}
              >
                Delete document
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function DocumentActions({
  document,
  deleting,
  onDelete,
}: {
  document: DocumentListItem;
  deleting: boolean;
  onDelete: (document: DocumentListItem) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1">
      <Link
        href={`/documents/${document.id}`}
        className="hover:bg-muted inline-flex h-7 items-center rounded-lg px-2 text-xs font-medium"
      >
        Open
      </Link>
      <Link
        href={`/chat/new?documentId=${document.id}`}
        className="hover:bg-muted inline-flex h-7 items-center gap-1 rounded-lg px-2 text-xs font-medium"
      >
        <MessageSquare className="size-3.5" aria-hidden />
        Chat
      </Link>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        disabled={deleting}
        onClick={() => {
          onDelete(document);
        }}
      >
        <Trash2 aria-hidden />
        {deleting ? "Deleting…" : "Delete"}
      </Button>
    </div>
  );
}

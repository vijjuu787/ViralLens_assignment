"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { StatusBadge } from "@/components/documents/status-badge";
import { ErrorState, PageLoading } from "@/components/feedback";
import { PdfViewer } from "@/components/pdf-viewer/pdf-viewer";
import { Button } from "@/components/ui/button";
import {
  documentFilePath,
  downloadDocumentFile,
  getDocument,
  probeDocumentFile,
} from "@/lib/api/documents";
import { apiBaseUrl } from "@/lib/api/client";
import { readCitationTarget, type CitationTarget } from "@/lib/citations";
import { formatFileSize, formatTimestamp } from "@/lib/format";
import { pageFromSearchParam } from "@/lib/pdf-navigation";

export function DocumentViewerScreen({ documentId }: { documentId: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const page = pageFromSearchParam(searchParams.get("page"));
  const [target] = useState<CitationTarget | null>(() => readCitationTarget(documentId));
  const [downloadError, setDownloadError] = useState<unknown>(null);

  const documentQuery = useQuery({
    queryKey: ["document", documentId],
    queryFn: () => getDocument(documentId),
  });
  const fileQuery = useQuery({
    queryKey: ["document-file", documentId],
    queryFn: () => probeDocumentFile(documentId),
    retry: false,
  });
  const download = useMutation({
    mutationFn: () =>
      downloadDocumentFile(documentId, documentQuery.data?.originalFileName ?? "document.pdf"),
    onError: (error) => {
      setDownloadError(error);
    },
  });

  function setPage(next: number) {
    const params = new URLSearchParams(searchParams.toString());
    params.set("page", String(next));
    router.replace(`/documents/${documentId}?${params.toString()}`);
  }

  if (documentQuery.isLoading) {
    return <PageLoading label="Loading document" />;
  }

  if (documentQuery.isError) {
    return (
      <div className="mx-auto max-w-lg px-6 py-10">
        <ErrorState
          title="Could not open this document"
          error={documentQuery.error}
          onRetry={() => {
            void documentQuery.refetch();
          }}
        />
      </div>
    );
  }

  const document = documentQuery.data;
  if (!document) {
    return null;
  }

  return (
    <div className="flex h-full min-h-0 flex-col gap-4 overflow-y-auto px-4 py-4 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="truncate text-lg font-semibold tracking-tight">{document.originalFileName}</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            {formatFileSize(document.fileSize)} · {formatTimestamp(document.createdAt)}
            {document.pageCount === null ? "" : ` · ${document.pageCount} pages`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <StatusBadge status={document.status} />
          <Link href={`/chat/new?documentId=${document.id}`}>
            <Button type="button" variant="outline">
              Chat
            </Button>
          </Link>
        </div>
      </div>
      {target?.snippet ? (
        <p className="bg-card text-sm leading-6 rounded-xl border px-4 py-3">
          <span className="text-muted-foreground mr-2 text-xs font-medium tracking-wide uppercase">
            Cited text
          </span>
          {target.snippet}
        </p>
      ) : null}
      {fileQuery.isLoading ? <PageLoading label="Checking the PDF file" /> : null}
      {fileQuery.isError ? (
        <ErrorState
          title="PDF file is not available"
          error={fileQuery.error}
          onRetry={() => {
            void fileQuery.refetch();
          }}
        />
      ) : null}
      {fileQuery.isSuccess ? (
        <PdfViewer
          fileUrl={`${apiBaseUrl}${documentFilePath(document.id)}`}
          title={document.originalFileName}
          page={page}
          highlights={target?.boundingBoxes ?? []}
          onPageChange={setPage}
          downloading={download.isPending}
          downloadError={downloadError}
          onDownload={() => {
            setDownloadError(null);
            download.mutate();
          }}
        />
      ) : null}
    </div>
  );
}

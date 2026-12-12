"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { DocumentBrowser } from "@/components/documents/document-browser";
import { PdfUpload } from "@/components/upload/pdf-upload";
import { documentsQueryKey, useDocuments } from "@/hooks/use-documents";
import { deleteDocument } from "@/lib/api/documents";

export function DocumentsScreen() {
  const queryClient = useQueryClient();
  const documents = useDocuments();
  const remove = useMutation({
    mutationFn: deleteDocument,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: documentsQueryKey });
    },
  });

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6">
        <div className="flex flex-col gap-1">
          <h1 className="text-xl font-semibold tracking-tight">My Documents</h1>
          <p className="text-muted-foreground text-sm">PDFs owned by your account.</p>
        </div>
        <PdfUpload />
        <DocumentBrowser
          documents={documents.data ?? []}
          isLoading={documents.isLoading}
          error={documents.error}
          onRetry={() => {
            void documents.refetch();
          }}
          onDelete={(documentId) => {
            remove.mutate(documentId);
          }}
          deletingId={remove.isPending ? (remove.variables ?? null) : null}
          deleteError={remove.error}
        />
      </div>
    </div>
  );
}

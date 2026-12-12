"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { PdfUpload } from "@/components/upload/pdf-upload";
import { StatusBadge } from "@/components/documents/status-badge";
import { EmptyState, ErrorState } from "@/components/feedback";
import { useDocuments } from "@/hooks/use-documents";
import { listConversations } from "@/lib/chat";
import { documentStats } from "@/lib/documents";
import { formatFileSize, formatTimestamp } from "@/lib/format";
import { conversationsQueryKey } from "@/components/chat/history-screen";

const stats = [
  { key: "total", label: "Total documents" },
  { key: "processed", label: "Processed" },
  { key: "processing", label: "Processing" },
] as const;

export function DashboardScreen() {
  const documents = useDocuments();
  const conversations = useQuery({
    queryKey: conversationsQueryKey,
    queryFn: listConversations,
    retry: false,
  });
  const counts = documentStats(documents.data ?? []);
  const recentDocuments = (documents.data ?? []).slice(0, 5);
  const recentConversations = (conversations.data ?? []).slice(0, 5);

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6">
        <div className="flex flex-col gap-1">
          <h1 className="text-xl font-semibold tracking-tight">Overview</h1>
          <p className="text-muted-foreground max-w-2xl text-sm leading-6">
            Your private document library. Counts come from the documents on this account.
          </p>
        </div>
        <dl className="grid gap-3 sm:grid-cols-3">
          {stats.map((stat) => (
            <div key={stat.key} className="bg-card rounded-xl border px-4 py-4">
              <dt className="text-muted-foreground text-sm">{stat.label}</dt>
              <dd className="mt-2 text-2xl font-semibold tracking-tight">
                {documents.isLoading ? "…" : documents.isError ? "—" : counts[stat.key]}
              </dd>
            </div>
          ))}
        </dl>
        {documents.isError ? (
          <ErrorState
            title="Could not load documents"
            error={documents.error}
            onRetry={() => {
              void documents.refetch();
            }}
          />
        ) : null}
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <section className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-medium">Recent documents</h2>
              <Link href="/documents" className="text-muted-foreground text-sm hover:text-foreground">
                View all
              </Link>
            </div>
            {documents.isLoading ? (
              <p className="text-muted-foreground text-sm" aria-busy="true">
                Loading documents
              </p>
            ) : recentDocuments.length === 0 && !documents.isError ? (
              <EmptyState
                title="No documents yet"
                description="Upload a PDF and it will show up here with its processing status."
              />
            ) : (
              <ul className="bg-card divide-y rounded-xl border">
                {recentDocuments.map((document) => (
                  <li key={document.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div className="min-w-0">
                      <Link href={`/documents/${document.id}`} className="block truncate text-sm font-medium">
                        {document.originalFileName}
                      </Link>
                      <p className="text-muted-foreground text-xs">
                        {formatFileSize(document.fileSize)} · {formatTimestamp(document.createdAt)}
                      </p>
                    </div>
                    <StatusBadge status={document.status} />
                  </li>
                ))}
              </ul>
            )}
          </section>
          <PdfUpload compact />
        </div>
        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-medium">Recent conversations</h2>
            <Link href="/chat" className="text-muted-foreground text-sm hover:text-foreground">
              Chat history
            </Link>
          </div>
          {conversations.isLoading ? (
            <p className="text-muted-foreground text-sm" aria-busy="true">
              Loading conversations
            </p>
          ) : conversations.isError ? (
            <ErrorState
              title="Recent conversations are not available"
              error={conversations.error}
              onRetry={() => {
                void conversations.refetch();
              }}
            />
          ) : recentConversations.length === 0 ? (
            <EmptyState
              title="No conversations yet"
              description="Questions you ask about a PDF will be listed here."
            />
          ) : (
            <ul className="bg-card divide-y rounded-xl border">
              {recentConversations.map((conversation) => (
                <li key={conversation.id} className="px-4 py-3">
                  <Link href={`/chat/${conversation.id}`} className="text-sm font-medium hover:underline">
                    {conversation.title}
                  </Link>
                  <p className="text-muted-foreground mt-1 text-xs">
                    {conversation.documentTitle ?? "Document not included"} ·{" "}
                    {formatTimestamp(conversation.updatedAt)}
                  </p>
                  <p className="text-muted-foreground mt-1 line-clamp-1 text-sm">
                    {conversation.preview ?? "No preview returned."}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

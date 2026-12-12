"use client";

import { Trash2 } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { EmptyState, ErrorState } from "@/components/feedback";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ConversationListItem } from "@/lib/chat";
import { formatTimestamp } from "@/lib/format";

export function ConversationHistory({
  conversations,
  isLoading,
  error,
  onRetry,
  onDelete,
  deletingId,
  deleteError,
}: {
  conversations: ConversationListItem[];
  isLoading: boolean;
  error: unknown;
  onRetry: () => void;
  onDelete: (conversationId: string) => void;
  deletingId: string | null;
  deleteError: unknown;
}) {
  const [search, setSearch] = useState("");
  const visible = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) {
      return conversations;
    }
    return conversations.filter((conversation) => {
      const haystack = [conversation.title, conversation.documentTitle, conversation.preview]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(query);
    });
  }, [conversations, search]);

  if (isLoading) {
    return (
      <div aria-busy="true" className="flex flex-col gap-3">
        <div className="bg-muted h-16 rounded-xl" />
        <div className="bg-muted h-16 rounded-xl" />
        <p className="text-muted-foreground text-sm">Loading conversations</p>
      </div>
    );
  }

  if (error) {
    return <ErrorState title="Chat history is not available" error={error} onRetry={onRetry} />;
  }

  return (
    <div className="flex flex-col gap-4">
      <Input
        value={search}
        onChange={(event) => {
          setSearch(event.target.value);
        }}
        placeholder="Search conversations"
        aria-label="Search conversations"
        disabled={conversations.length === 0}
      />
      {deleteError ? <ErrorState title="Could not delete the conversation" error={deleteError} /> : null}
      {conversations.length === 0 ? (
        <EmptyState
          title="No conversations yet"
          description="Start a conversation from a document once chat creation is available."
          action={
            <Link href="/chat/new" className="text-sm font-medium underline-offset-4 hover:underline">
              New conversation
            </Link>
          }
        />
      ) : visible.length === 0 ? (
        <EmptyState title="No matching conversations" description="Try another title or document name." />
      ) : (
        <ul className="flex flex-col gap-2">
          {visible.map((conversation) => (
            <li key={conversation.id} className="bg-card flex items-start gap-3 rounded-xl border px-4 py-3">
              <div className="min-w-0 flex-1">
                <Link href={`/chat/${conversation.id}`} className="block truncate text-sm font-medium hover:underline">
                  {conversation.title}
                </Link>
                <p className="text-muted-foreground mt-1 text-xs">
                  {conversation.documentTitle ?? "Document not included in the response"} ·{" "}
                  {formatTimestamp(conversation.updatedAt)}
                </p>
                <p className="text-muted-foreground mt-1 line-clamp-2 text-sm">
                  {conversation.preview ?? "No preview returned."}
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={deletingId === conversation.id}
                onClick={() => {
                  onDelete(conversation.id);
                }}
              >
                <Trash2 aria-hidden />
                {deletingId === conversation.id ? "Deleting…" : "Delete"}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

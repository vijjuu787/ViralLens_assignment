"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { CitationList } from "@/components/citations/citation-card";
import { ChatComposer } from "@/components/chat/chat-composer";
import { MarkdownMessage } from "@/components/chat/markdown-message";
import { EmptyState, ErrorState, IntegrationNotice, PageLoading } from "@/components/feedback";
import { useDocuments } from "@/hooks/use-documents";
import { getErrorMessage } from "@/lib/api/errors";
import {
  getConversation,
  isConversationId,
  listMessages,
  SUGGESTED_QUESTIONS,
  submitChatMessage,
  type ChatMessage,
} from "@/lib/chat";
import { formatTimestamp } from "@/lib/format";
import { cn } from "@/lib/utils";

export function ChatScreen({ conversationId }: { conversationId: string }) {
  const isNew = conversationId === "new";
  const activeId = !isNew && isConversationId(conversationId) ? conversationId : null;
  const invalid = !isNew && !activeId;

  if (invalid) {
    return (
      <div className="mx-auto max-w-lg px-6 py-10">
        <ErrorState title="Invalid conversation" error={new Error("That conversation link is not valid.")} />
      </div>
    );
  }

  return <ChatSession conversationId={activeId} />;
}

function ChatSession({ conversationId }: { conversationId: string | null }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const documents = useDocuments();
  const requestedDocumentId = searchParams.get("documentId");
  const [documentId, setDocumentId] = useState<string | null>(requestedDocumentId);
  const [draft, setDraft] = useState("");
  const [failedContent, setFailedContent] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const ownedDocumentId =
    documents.data?.some((document) => document.id === documentId) ? documentId : null;

  const conversation = useQuery({
    queryKey: ["conversation", conversationId],
    queryFn: () => getConversation(conversationId ?? ""),
    enabled: Boolean(conversationId),
  });
  const messages = useQuery({
    queryKey: ["messages", conversationId],
    queryFn: () => listMessages(conversationId ?? ""),
    enabled: Boolean(conversationId),
  });

  const send = useMutation({
    mutationFn: submitChatMessage,
    onSuccess: async (result) => {
      setDraft("");
      setFailedContent(null);
      queryClient.setQueryData<ChatMessage[]>(["messages", result.conversationId], (current) => [
        ...(current ?? []),
        result.result.message,
        ...(result.result.reply ? [result.result.reply] : []),
      ]);
      if (result.conversationId !== conversationId) {
        router.push(`/chat/${result.conversationId}`);
        return;
      }
      await queryClient.invalidateQueries({ queryKey: ["messages", result.conversationId] });
    },
  });

  const transcript = messages.data ?? [];
  const pending = send.isPending;

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [transcript.length, pending]);

  function submit(content: string) {
    const trimmed = content.trim();
    if (!trimmed || pending) {
      return;
    }
    setFailedContent(trimmed);
    send.mutate(
      {
        conversationId,
        documentId: ownedDocumentId,
        content: trimmed,
      },
      {
        onError: () => {
          setFailedContent(trimmed);
        },
      },
    );
  }

  const needsDocument = !conversationId && !ownedDocumentId;
  const composerDisabled = needsDocument || documents.isLoading || Boolean(messages.error);

  return (
    <div className="flex h-full min-h-0">
      <aside className="bg-card hidden w-72 shrink-0 flex-col border-r lg:flex">
        <ChatSidebar
          documentId={ownedDocumentId}
          onDocumentChange={setDocumentId}
          documents={documents.data ?? []}
          documentsLoading={documents.isLoading}
        />
      </aside>
      <section className="flex min-w-0 flex-1 flex-col">
        <header className="bg-card flex items-center justify-between gap-3 border-b px-4 py-3">
          <div className="min-w-0">
            <h1 className="truncate text-sm font-medium">
              {conversationId ? (conversation.data?.title ?? "Conversation") : "New conversation"}
            </h1>
            <p className="text-muted-foreground truncate text-xs">
              {conversationId
                ? "Document association is not included on this conversation."
                : ownedDocumentId
                  ? (documents.data?.find((document) => document.id === ownedDocumentId)?.originalFileName ??
                    "Selected document")
                  : "Choose a document"}
            </p>
          </div>
          <Link href="/chat/new" className="text-sm font-medium underline-offset-4 hover:underline">
            New
          </Link>
        </header>
        <div className="border-b px-4 py-3 lg:hidden">
          <label className="text-muted-foreground mb-1 block text-xs" htmlFor="mobile-document">
            Document
          </label>
          <DocumentSelect
            id="mobile-document"
            documentId={ownedDocumentId}
            documents={documents.data ?? []}
            disabled={documents.isLoading}
            onChange={setDocumentId}
          />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-6">
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
            {conversation.isError ? (
              <ErrorState
                title="Could not open this conversation"
                error={conversation.error}
                onRetry={() => {
                  void conversation.refetch();
                }}
              />
            ) : null}
            {messages.isLoading ? <PageLoading label="Loading messages" /> : null}
            {messages.isError ? (
              <ErrorState
                title="Could not load messages"
                error={messages.error}
                onRetry={() => {
                  void messages.refetch();
                }}
              />
            ) : null}
            {!messages.isLoading && !messages.isError && transcript.length === 0 ? (
              <div className="flex flex-col gap-4">
                <EmptyState
                  title="Ask about a document"
                  description="Questions are sent to your account. Answers and citations appear when the chat API returns them."
                />
                <div className="grid gap-2 sm:grid-cols-2">
                  {SUGGESTED_QUESTIONS.map((question) => (
                    <button
                      key={question}
                      type="button"
                      className="bg-card hover:bg-muted rounded-xl border px-3 py-3 text-left text-sm transition-colors disabled:opacity-50"
                      disabled={composerDisabled || pending}
                      onClick={() => {
                        setDraft(question);
                        submit(question);
                      }}
                    >
                      {question}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
            {transcript.map((message) => (
              <MessageBubble key={message.id} message={message} />
            ))}
            {pending ? (
              <p className="text-muted-foreground text-sm" aria-live="polite">
                Thinking…
              </p>
            ) : null}
            {send.isError ? <IntegrationNotice error={send.error} /> : null}
            <div ref={bottomRef} />
          </div>
        </div>
        <ChatComposer
          value={draft}
          onChange={setDraft}
          pending={pending}
          disabled={composerDisabled}
          errorMessage={send.isError ? getErrorMessage(send.error, "Could not send the message.") : null}
          onRetry={
            send.isError && failedContent
              ? () => {
                  submit(failedContent);
                }
              : undefined
          }
          onSubmit={() => {
            submit(draft);
          }}
        />
      </section>
    </div>
  );
}

function ChatSidebar({
  documents,
  documentsLoading,
  documentId,
  onDocumentChange,
}: {
  documents: Array<{ id: string; originalFileName: string }>;
  documentsLoading: boolean;
  documentId: string | null;
  onDocumentChange: (documentId: string) => void;
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
      <div>
        <h2 className="text-xs font-medium tracking-wide uppercase">Documents</h2>
        {documentsLoading ? (
          <p className="text-muted-foreground mt-2 text-sm">Loading documents</p>
        ) : documents.length === 0 ? (
          <p className="text-muted-foreground mt-2 text-sm">No documents yet.</p>
        ) : (
          <DocumentSelect
            id="sidebar-document"
            className="mt-2"
            documentId={documentId}
            documents={documents}
            onChange={onDocumentChange}
          />
        )}
      </div>
      <Link href="/chat" className="text-sm underline-offset-4 hover:underline">
        All conversations
      </Link>
    </div>
  );
}

function DocumentSelect({
  id,
  documentId,
  documents,
  disabled,
  className,
  onChange,
}: {
  id: string;
  documentId: string | null;
  documents: Array<{ id: string; originalFileName: string }>;
  disabled?: boolean;
  className?: string;
  onChange: (documentId: string) => void;
}) {
  return (
    <select
      id={id}
      className={cn("border-input bg-background h-9 w-full rounded-lg border px-2 text-sm", className)}
      aria-label="Document"
      value={documentId ?? ""}
      disabled={disabled}
      onChange={(event) => {
        onChange(event.target.value);
      }}
    >
      <option value="">Select a document</option>
      {documents.map((document) => (
        <option key={document.id} value={document.id}>
          {document.originalFileName}
        </option>
      ))}
    </select>
  );
}

function MessageBubble({ message }: { message: ChatMessage }) {
  const isUser = message.role === "USER";
  return (
    <article className={cn("flex", isUser ? "justify-end" : "justify-start")}>
      <div
        className={cn(
          "max-w-[85%] rounded-2xl px-3 py-2",
          isUser ? "bg-primary text-primary-foreground" : "bg-card border",
        )}
      >
        {isUser ? (
          <p className="text-sm leading-6 whitespace-pre-wrap">{message.content}</p>
        ) : (
          <MarkdownMessage content={message.content} />
        )}
        <p className={cn("mt-1 text-[11px]", isUser ? "text-primary-foreground/70" : "text-muted-foreground")}>
          {formatTimestamp(message.createdAt)}
        </p>
        {isUser ? null : <CitationList citations={message.citations} />}
      </div>
    </article>
  );
}

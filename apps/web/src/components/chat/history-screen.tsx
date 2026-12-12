"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { ConversationHistory } from "@/components/chat/conversation-history";
import { Button } from "@/components/ui/button";
import { deleteConversation, listConversations } from "@/lib/chat";

export const conversationsQueryKey = ["conversations"] as const;

export function HistoryScreen() {
  const queryClient = useQueryClient();
  const conversations = useQuery({
    queryKey: conversationsQueryKey,
    queryFn: listConversations,
    retry: false,
  });
  const remove = useMutation({
    mutationFn: deleteConversation,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: conversationsQueryKey });
    },
  });

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6 sm:px-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold tracking-tight">Chat History</h1>
            <p className="text-muted-foreground text-sm">Conversations saved on your account.</p>
          </div>
          <Link href="/chat/new">
            <Button type="button">New conversation</Button>
          </Link>
        </div>
        <ConversationHistory
          conversations={conversations.data ?? []}
          isLoading={conversations.isLoading}
          error={conversations.error}
          onRetry={() => {
            void conversations.refetch();
          }}
          onDelete={(conversationId) => {
            remove.mutate(conversationId);
          }}
          deletingId={remove.isPending ? (remove.variables ?? null) : null}
          deleteError={remove.error}
        />
      </div>
    </div>
  );
}

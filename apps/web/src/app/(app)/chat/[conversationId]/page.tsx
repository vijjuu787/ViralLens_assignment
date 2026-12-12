import type { Metadata } from "next";
import { Suspense } from "react";
import { ChatScreen } from "@/components/chat/chat-screen";
import { PageLoading } from "@/components/feedback";

export const metadata: Metadata = {
  title: "Chat · ViralLens",
};

export default async function ConversationPage({
  params,
}: {
  params: Promise<{ conversationId: string }>;
}) {
  const { conversationId } = await params;
  return (
    <Suspense fallback={<PageLoading label="Opening conversation" />}>
      <ChatScreen conversationId={conversationId} />
    </Suspense>
  );
}

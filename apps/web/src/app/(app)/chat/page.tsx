import type { Metadata } from "next";
import { HistoryScreen } from "@/components/chat/history-screen";

export const metadata: Metadata = {
  title: "Chat history · ViralLens",
};

export default function ChatHistoryPage() {
  return <HistoryScreen />;
}

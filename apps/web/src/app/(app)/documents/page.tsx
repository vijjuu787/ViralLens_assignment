import type { Metadata } from "next";
import { DocumentsScreen } from "@/components/documents/documents-screen";

export const metadata: Metadata = {
  title: "Documents · ViralLens",
};

export default function DocumentsPage() {
  return <DocumentsScreen />;
}

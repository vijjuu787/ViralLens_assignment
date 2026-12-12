import type { Metadata } from "next";
import { Suspense } from "react";
import { PageLoading } from "@/components/feedback";
import { DocumentViewerScreen } from "@/components/pdf-viewer/document-viewer-screen";

export const metadata: Metadata = {
  title: "Document · ViralLens",
};

export default async function DocumentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <Suspense fallback={<PageLoading label="Opening document" />}>
      <DocumentViewerScreen key={id} documentId={id} />
    </Suspense>
  );
}

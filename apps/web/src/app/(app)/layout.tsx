import type { ReactNode } from "react";
import { Suspense } from "react";
import { AppFrame } from "@/components/layout/app-frame";
import { PageLoading } from "@/components/feedback";

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<PageLoading label="Loading ViralLens" />}>
      <AppFrame>{children}</AppFrame>
    </Suspense>
  );
}

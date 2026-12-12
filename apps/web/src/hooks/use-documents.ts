"use client";

import { useQuery } from "@tanstack/react-query";
import { listDocuments } from "@/lib/api/documents";

export const documentsQueryKey = ["documents"] as const;

export function useDocuments() {
  return useQuery({
    queryKey: documentsQueryKey,
    queryFn: listDocuments,
    refetchInterval: (query) => {
      const documents = query.state.data;
      if (!documents?.some((document) => document.status === "PROCESSING" || document.status === "QUEUED")) {
        return false;
      }
      return 5_000;
    },
  });
}

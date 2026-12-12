"use client";

import type { HealthResponse } from "@virallens/shared";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api/client";

export function useApiHealth() {
  return useQuery({
    queryKey: ["api-health"],
    queryFn: async () => {
      const response = await api.get<HealthResponse>("/api/health");
      return response.data;
    },
    retry: 1,
    refetchInterval: 30_000,
  });
}

"use client";

import { useQuery } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import { getCurrentUser } from "@/lib/api/auth";

export const currentUserQueryKey = ["auth", "me"] as const;

function subscribe() {
  return () => {};
}

export function useCurrentUser() {
  const isBrowser = useSyncExternalStore(subscribe, () => true, () => false);

  return useQuery({
    queryKey: currentUserQueryKey,
    queryFn: getCurrentUser,
    enabled: isBrowser,
    retry: false,
    staleTime: 60_000,
  });
}

"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { logout } from "@/lib/api/auth";
import { isUnauthorized } from "@/lib/api/errors";

export function useLogout() {
  const router = useRouter();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async () => {
      try {
        await logout();
      } catch (error) {
        if (!isUnauthorized(error)) {
          throw error;
        }
      }
    },
    onSuccess: () => {
      queryClient.clear();
      router.replace("/login");
    },
  });
}

"use client";

import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { PageLoading, ErrorState } from "@/components/feedback";
import { useCurrentUser } from "@/hooks/use-current-user";
import { isUnauthorized } from "@/lib/api/errors";

export function AuthGate({ mode, children }: { mode: "user" | "guest"; children: ReactNode }) {
  const router = useRouter();
  const user = useCurrentUser();

  const redirectToLogin = mode === "user" && user.isError && isUnauthorized(user.error);
  const redirectToDashboard = mode === "guest" && Boolean(user.data);
  const hideChildren = mode === "guest" ? Boolean(user.data) : !user.data;

  useEffect(() => {
    if (redirectToLogin) {
      router.replace("/login");
    }
    if (redirectToDashboard) {
      router.replace("/dashboard");
    }
  }, [redirectToDashboard, redirectToLogin, router]);

  return (
    <>
      {mode === "user" && user.isPending ? <PageLoading label="Checking your session" /> : null}
      {redirectToLogin ? <PageLoading label="Redirecting to sign in" /> : null}
      {redirectToDashboard ? <PageLoading label="Redirecting to the dashboard" /> : null}
      {mode === "user" && user.isError && !isUnauthorized(user.error) ? (
        <div className="mx-auto flex w-full max-w-lg flex-1 items-center px-6 py-16">
          <ErrorState
            title="Could not verify your session"
            error={user.error}
            onRetry={() => {
              void user.refetch();
            }}
          />
        </div>
      ) : null}
      <div hidden={hideChildren}>{children}</div>
    </>
  );
}
"use client";

import { ErrorState, PageLoading } from "@/components/feedback";
import { Button } from "@/components/ui/button";
import { useCurrentUser } from "@/hooks/use-current-user";
import { useLogout } from "@/hooks/use-logout";
import { getErrorMessage } from "@/lib/api/errors";

export function SettingsScreen() {
  const user = useCurrentUser();
  const logout = useLogout();

  if (user.isPending) {
    return <PageLoading label="Loading account" />;
  }

  if (user.isError || !user.data) {
    return (
      <div className="mx-auto max-w-lg px-6 py-10">
        <ErrorState
          title="Could not load your account"
          error={user.error}
          onRetry={() => {
            void user.refetch();
          }}
        />
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto flex w-full max-w-xl flex-col gap-6 px-4 py-6 sm:px-6">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Settings</h1>
          <p className="text-muted-foreground text-sm">Account details from your session.</p>
        </div>
        <dl className="bg-card divide-y rounded-xl border">
          <div className="px-4 py-3">
            <dt className="text-muted-foreground text-xs">Name</dt>
            <dd className="mt-1 text-sm">{user.data.name}</dd>
          </div>
          <div className="px-4 py-3">
            <dt className="text-muted-foreground text-xs">Email</dt>
            <dd className="mt-1 text-sm">{user.data.email}</dd>
          </div>
        </dl>
        <p className="text-muted-foreground text-sm leading-6">
          Profile updates are not available. The API exposes the signed-in user and logout only.
        </p>
        {logout.isError ? (
          <p className="text-destructive text-sm" role="alert">
            {getErrorMessage(logout.error, "Could not log out.")}
          </p>
        ) : null}
        <div>
          <Button
            type="button"
            variant="outline"
            disabled={logout.isPending}
            onClick={() => {
              logout.mutate();
            }}
          >
            {logout.isPending ? "Logging out…" : "Log out"}
          </Button>
        </div>
      </div>
    </div>
  );
}

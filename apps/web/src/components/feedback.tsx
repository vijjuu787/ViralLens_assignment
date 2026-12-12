import { AlertCircle, Inbox } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { getErrorMessage, MissingEndpointError } from "@/lib/api/errors";
import { cn } from "@/lib/utils";

export function PageLoading({ label }: { label: string }) {
  return (
    <div className="flex h-full min-h-40 items-center justify-center px-6" aria-busy="true">
      <p className="text-muted-foreground text-sm">{label}</p>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="bg-card flex flex-col items-center gap-3 rounded-xl border border-dashed px-6 py-14 text-center">
      <span className="bg-muted text-muted-foreground flex size-10 items-center justify-center rounded-full">
        <Inbox className="size-5" aria-hidden />
      </span>
      <div className="flex max-w-sm flex-col gap-1">
        <h2 className="text-sm font-medium">{title}</h2>
        <p className="text-muted-foreground text-sm leading-6">{description}</p>
      </div>
      {action}
    </div>
  );
}

export function ErrorState({
  title = "Something went wrong",
  error,
  onRetry,
}: {
  title?: string;
  error: unknown;
  onRetry?: () => void;
}) {
  return (
    <div className="bg-card flex flex-col gap-3 rounded-xl border px-4 py-4" role="alert">
      <div className="flex items-start gap-2">
        <AlertCircle className="text-destructive mt-0.5 size-4 shrink-0" aria-hidden />
        <div className="flex flex-col gap-1">
          <h2 className="text-sm font-medium">{title}</h2>
          <IntegrationNotice error={error} />
        </div>
      </div>
      {onRetry ? (
        <div>
          <Button type="button" variant="outline" size="sm" onClick={onRetry}>
            Try again
          </Button>
        </div>
      ) : null}
    </div>
  );
}

export function IntegrationNotice({ error, className }: { error: unknown; className?: string }) {
  if (error instanceof MissingEndpointError) {
    return (
      <div className={cn("flex flex-col gap-1 text-sm", className)}>
        <p>{error.message}</p>
        <p className="text-muted-foreground">{error.apiMessage}</p>
        <p className="font-mono text-xs">
          {error.endpoint.method} {error.endpoint.path}
        </p>
        <p className="text-muted-foreground leading-6">{error.endpoint.detail}</p>
      </div>
    );
  }

  return (
    <p className={cn("text-muted-foreground text-sm", className)}>
      {getErrorMessage(error, "Request failed")}
    </p>
  );
}

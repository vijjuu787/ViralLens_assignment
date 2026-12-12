"use client";

import { useApiHealth } from "@/hooks/use-api-health";

export function ApiStatus() {
  const health = useApiHealth();

  const label = health.isPending
    ? "Checking API"
    : health.isError
      ? "API unreachable"
      : "API connected";

  const tone = health.isSuccess
    ? "bg-primary"
    : health.isError
      ? "bg-destructive"
      : "bg-muted-foreground";

  return (
    <p className="text-muted-foreground flex items-center gap-2 text-sm">
      <span className={`size-2 rounded-full ${tone}`} aria-hidden />
      <span>{label}</span>
    </p>
  );
}

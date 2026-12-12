import { ScanSearch } from "lucide-react";
import Link from "next/link";

export function Brand({ href = "/", compact = false }: { href?: string; compact?: boolean }) {
  return (
    <Link href={href} className="flex min-w-0 items-center gap-2.5">
      <span className="bg-primary text-primary-foreground flex size-8 shrink-0 items-center justify-center rounded-lg">
        <ScanSearch className="size-4" aria-hidden />
      </span>
      {compact ? null : (
        <span className="min-w-0 leading-tight">
          <span className="block truncate text-sm font-semibold tracking-tight">ViralLens</span>
          <span className="text-muted-foreground block truncate text-xs">Chat with your documents</span>
        </span>
      )}
    </Link>
  );
}

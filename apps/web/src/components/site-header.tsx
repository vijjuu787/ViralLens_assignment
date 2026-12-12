import { ScanSearch } from "lucide-react";
import { ApiStatus } from "@/components/api-status";
import { Button } from "@/components/ui/button";

export function SiteHeader() {
  return (
    <header className="border-border bg-background/90 sticky top-0 z-10 border-b backdrop-blur">
      <div className="mx-auto flex h-16 w-full max-w-5xl items-center justify-between gap-4 px-6">
        <div className="flex items-center gap-3">
          <span className="bg-primary text-primary-foreground flex size-8 items-center justify-center rounded-lg">
            <ScanSearch className="size-4" aria-hidden />
          </span>
          <div className="leading-tight">
            <p className="text-sm font-semibold tracking-tight">ViralLens</p>
            <p className="text-muted-foreground text-xs">Chat with your documents</p>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <ApiStatus />
          <Button variant="outline" disabled>
            Sign in
          </Button>
        </div>
      </div>
    </header>
  );
}

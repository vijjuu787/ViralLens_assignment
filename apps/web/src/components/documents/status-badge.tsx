import type { DocumentStatusName } from "@virallens/shared";
import { Badge } from "@/components/ui/badge";
import { DOCUMENT_STATUS_LABEL } from "@/lib/documents";
import { cn } from "@/lib/utils";

const tones: Record<DocumentStatusName, string> = {
  UPLOADED: "border-border text-foreground",
  QUEUED: "border-border bg-muted text-foreground",
  PROCESSING: "border-border bg-muted text-foreground",
  READY: "border-border bg-secondary text-secondary-foreground",
  COMPLETED: "border-border bg-secondary text-secondary-foreground",
  FAILED: "border-destructive/30 bg-destructive/10 text-destructive",
  DELETING: "border-border text-muted-foreground",
};

export function StatusBadge({ status }: { status: DocumentStatusName }) {
  return (
    <Badge className={cn(tones[status])}>
      <span
        className={cn("size-1.5 rounded-full", status === "FAILED" ? "bg-destructive" : "bg-foreground/70")}
        aria-hidden
      />
      {DOCUMENT_STATUS_LABEL[status]}
    </Badge>
  );
}

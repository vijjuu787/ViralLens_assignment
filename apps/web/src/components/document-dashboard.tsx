import { FileText, MessageSquareText, Quote } from "lucide-react";
import { Button } from "@/components/ui/button";

const stats = [
  { label: "Documents", value: "—", icon: FileText },
  { label: "Questions", value: "—", icon: MessageSquareText },
  { label: "Citations", value: "—", icon: Quote },
];

export function DocumentDashboard() {
  return (
    <section className="flex flex-col gap-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-2">
          <h1 className="text-3xl font-semibold tracking-tight">Documents</h1>
          <p className="text-muted-foreground max-w-xl text-sm leading-6">
            Upload PDFs and ask questions about them. Document storage and chat
            are not connected yet.
          </p>
        </div>
        <Button disabled>Upload PDF</Button>
      </div>

      <dl className="grid gap-3 sm:grid-cols-3">
        {stats.map((stat) => {
          const Icon = stat.icon;

          return (
            <div key={stat.label} className="bg-card rounded-xl border px-4 py-4">
              <dt className="text-muted-foreground flex items-center gap-2 text-sm">
                <Icon className="size-4" aria-hidden />
                {stat.label}
              </dt>
              <dd className="mt-3 text-2xl font-semibold tracking-tight">{stat.value}</dd>
            </div>
          );
        })}
      </dl>

      <div className="bg-card flex flex-col items-center gap-3 rounded-xl border border-dashed px-6 py-16 text-center">
        <span className="bg-muted text-muted-foreground flex size-10 items-center justify-center rounded-full">
          <FileText className="size-5" aria-hidden />
        </span>
        <div className="flex flex-col gap-1">
          <h2 className="text-base font-medium">No documents yet</h2>
          <p className="text-muted-foreground max-w-sm text-sm leading-6">
            Your library will appear here after uploads, replacement, and deletion
            are added.
          </p>
        </div>
      </div>
    </section>
  );
}

"use client";

import Link from "next/link";
import { citationHref, saveCitationTarget, type Citation } from "@/lib/citations";

export function CitationList({ citations }: { citations: Citation[] }) {
  if (citations.length === 0) {
    return null;
  }

  return (
    <ol className="mt-3 flex flex-col gap-2">
      {citations.map((citation, index) => (
        <li key={`${citation.documentId ?? "doc"}-${citation.pageNumber ?? "page"}-${index}`}>
          <CitationCard citation={citation} />
        </li>
      ))}
    </ol>
  );
}

export function CitationCard({ citation }: { citation: Citation }) {
  const href = citationHref(citation);
  const title = citation.documentName ?? "Untitled document";
  const body = (
    <span className="flex flex-col gap-1">
      <span className="flex items-center gap-2">
        {citation.reference ? (
          <span className="bg-muted inline-flex size-5 items-center justify-center rounded text-[11px] font-medium">
            {citation.reference}
          </span>
        ) : null}
        <span className="truncate text-sm font-medium">{title}</span>
      </span>
      <span className="text-muted-foreground text-xs">
        {citation.pageNumber ? `Page ${citation.pageNumber}` : "Page not provided"}
        {citation.boundingBoxes.length > 0 ? " · Highlight available" : ""}
      </span>
      {citation.snippet ? (
        <span className="text-foreground/80 line-clamp-3 text-sm leading-6">{citation.snippet}</span>
      ) : (
        <span className="text-muted-foreground text-sm">Snippet not provided.</span>
      )}
    </span>
  );

  if (!href) {
    return <div className="bg-muted/40 rounded-lg border px-3 py-2">{body}</div>;
  }

  return (
    <Link
      href={href}
      onClick={() => {
        saveCitationTarget(citation);
      }}
      className="bg-muted/40 hover:bg-muted block rounded-lg border px-3 py-2 transition-colors"
    >
      {body}
    </Link>
  );
}

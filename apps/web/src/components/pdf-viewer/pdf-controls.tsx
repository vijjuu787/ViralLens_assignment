"use client";

import { ChevronLeft, ChevronRight, Download, ZoomIn, ZoomOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MAX_ZOOM, MIN_ZOOM } from "@/lib/pdf-navigation";

export function PdfControls({
  title,
  page,
  numPages,
  zoom,
  onPageChange,
  onZoomIn,
  onZoomOut,
  onDownload,
  downloading,
}: {
  title: string;
  page: number;
  numPages: number | null;
  zoom: number;
  onPageChange: (page: number) => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onDownload?: () => void;
  downloading?: boolean;
}) {
  const pageCount = numPages ?? 0;
  return (
    <div className="bg-card flex flex-wrap items-center gap-2 border-b px-3 py-2">
      <h2 className="mr-auto min-w-0 truncate text-sm font-medium">{title}</h2>
      <Button
        type="button"
        variant="outline"
        size="icon-sm"
        aria-label="Previous page"
        disabled={!numPages || page <= 1}
        onClick={() => {
          onPageChange(page - 1);
        }}
      >
        <ChevronLeft aria-hidden />
      </Button>
      <p className="text-muted-foreground min-w-24 text-center text-xs" aria-live="polite">
        Page {page}
        {numPages ? ` of ${numPages}` : ""}
      </p>
      <Button
        type="button"
        variant="outline"
        size="icon-sm"
        aria-label="Next page"
        disabled={!numPages || page >= pageCount}
        onClick={() => {
          onPageChange(page + 1);
        }}
      >
        <ChevronRight aria-hidden />
      </Button>
      <Button
        type="button"
        variant="outline"
        size="icon-sm"
        aria-label="Zoom out"
        disabled={zoom <= MIN_ZOOM}
        onClick={onZoomOut}
      >
        <ZoomOut aria-hidden />
      </Button>
      <Button
        type="button"
        variant="outline"
        size="icon-sm"
        aria-label="Zoom in"
        disabled={zoom >= MAX_ZOOM}
        onClick={onZoomIn}
      >
        <ZoomIn aria-hidden />
      </Button>
      {onDownload ? (
        <Button type="button" variant="outline" size="sm" disabled={downloading} onClick={onDownload}>
          <Download aria-hidden />
          {downloading ? "Downloading…" : "Download"}
        </Button>
      ) : null}
    </div>
  );
}

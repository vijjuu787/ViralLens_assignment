"use client";

import { useMemo, useState } from "react";
import { Document, Page, pdfjs } from "react-pdf";
import { PdfControls } from "@/components/pdf-viewer/pdf-controls";
import type { CitationBoundingBox } from "@/lib/citations";
import { changeZoom, clampPage, ZOOM_STEP } from "@/lib/pdf-navigation";
import "react-pdf/dist/Page/AnnotationLayer.css";
import "react-pdf/dist/Page/TextLayer.css";

pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

export function PdfViewer({
  fileUrl,
  title,
  page,
  highlights,
  onPageChange,
  onDownload,
  downloading,
  downloadError,
}: {
  fileUrl: string;
  title: string;
  page: number;
  highlights: CitationBoundingBox[];
  onPageChange: (page: number) => void;
  onDownload: () => void;
  downloading: boolean;
  downloadError: unknown;
}) {
  const [numPages, setNumPages] = useState<number | null>(null);
  const [zoom, setZoom] = useState(1);
  const [loadError, setLoadError] = useState<string | null>(null);
  const options = useMemo(
    () => ({
      disableAutoFetch: true,
      withCredentials: true,
      rangeChunkSize: 65536,
    }),
    [],
  );
  const visiblePage = numPages ? clampPage(page, numPages) : page;
  const pageHighlights = highlights.filter((box) => box.pageNumber === visiblePage);

  return (
    <div className="bg-card flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border">
      <PdfControls
        title={title}
        page={visiblePage}
        numPages={numPages}
        zoom={zoom}
        downloading={downloading}
        onDownload={onDownload}
        onPageChange={(next) => {
          onPageChange(numPages ? clampPage(next, numPages) : next);
        }}
        onZoomIn={() => {
          setZoom((current) => changeZoom(current, ZOOM_STEP));
        }}
        onZoomOut={() => {
          setZoom((current) => changeZoom(current, -ZOOM_STEP));
        }}
      />
      <div className="bg-muted/40 min-h-0 flex-1 overflow-auto p-4">
        {loadError ? (
          <p className="text-destructive text-sm" role="alert">
            {loadError}
          </p>
        ) : (
          <Document
            file={fileUrl}
            options={options}
            loading={<p className="text-muted-foreground text-sm">Loading PDF</p>}
            onLoadSuccess={(pdf) => {
              setNumPages(pdf.numPages);
              setLoadError(null);
              if (page > pdf.numPages) {
                onPageChange(pdf.numPages);
              }
            }}
            onLoadError={() => {
              setLoadError("The PDF could not be rendered.");
            }}
          >
            <div className="relative inline-block">
              <Page
                pageNumber={visiblePage}
                scale={zoom}
                loading={<p className="text-muted-foreground text-sm">Loading page</p>}
              />
              {pageHighlights.map((box, index) => (
                <span
                  key={`${box.pageNumber}-${index}`}
                  data-testid="pdf-highlight"
                  className="pointer-events-none absolute bg-yellow-300/40 ring-1 ring-yellow-600/50"
                  style={{
                    left: `${box.x * 100}%`,
                    top: `${box.y * 100}%`,
                    width: `${box.width * 100}%`,
                    height: `${box.height * 100}%`,
                  }}
                />
              ))}
            </div>
          </Document>
        )}
        {downloadError ? (
          <p className="text-destructive mt-3 text-sm" role="alert">
            Download failed.
          </p>
        ) : null}
      </div>
    </div>
  );
}

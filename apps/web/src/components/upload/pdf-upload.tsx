"use client";

import { useQueryClient } from "@tanstack/react-query";
import { FileText, Upload, X } from "lucide-react";
import { useRef, useState } from "react";
import { IntegrationNotice } from "@/components/feedback";
import { Button } from "@/components/ui/button";
import { documentsQueryKey } from "@/hooks/use-documents";
import { uploadDocument } from "@/lib/api/documents";
import { isRequestCanceled } from "@/lib/api/errors";
import { formatBytes } from "@/lib/format";
import { validatePdfFile } from "@/lib/validations/pdf";

type UploadState =
  | { kind: "idle" }
  | { kind: "ready" }
  | { kind: "uploading"; progress: number }
  | { kind: "success"; name: string }
  | { kind: "cancelled" }
  | { kind: "error"; error: unknown };

export function PdfUpload({ compact = false }: { compact?: boolean }) {
  const queryClient = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [state, setState] = useState<UploadState>({ kind: "idle" });
  const uploadingRef = useRef(false);
  const uploading = state.kind === "uploading";

  function chooseFile(next: File | null, extraCount = 0) {
    if (uploading) {
      return;
    }
    if (extraCount > 0) {
      setFile(null);
      setValidationError("Upload one PDF at a time.");
      setState({ kind: "idle" });
      return;
    }
    if (!next) {
      setFile(null);
      setValidationError(null);
      setState({ kind: "idle" });
      return;
    }
    const message = validatePdfFile(next);
    setFile(message ? null : next);
    setValidationError(message);
    setState(message ? { kind: "idle" } : { kind: "ready" });
  }

  async function startUpload() {
    if (!file || uploadingRef.current) {
      return;
    }
    const message = validatePdfFile(file);
    if (message) {
      setValidationError(message);
      return;
    }

    uploadingRef.current = true;
    const controller = new AbortController();
    abortRef.current = controller;
    setState({ kind: "uploading", progress: 0 });
    setValidationError(null);

    try {
      await uploadDocument(file, {
        signal: controller.signal,
        onProgress: (fraction) => {
          const percent = Math.min(99, Math.max(0, Math.round(fraction * 100)));
          setState({ kind: "uploading", progress: percent / 100 });
        },
      });
      setState({ kind: "success", name: file.name });
      setFile(null);
      if (inputRef.current) {
        inputRef.current.value = "";
      }
      await queryClient.invalidateQueries({ queryKey: documentsQueryKey });
    } catch (error) {
      if (isRequestCanceled(error)) {
        setState({ kind: "cancelled" });
        return;
      }
      setState({ kind: "error", error });
    } finally {
      uploadingRef.current = false;
      abortRef.current = null;
    }
  }

  return (
    <section className="bg-card flex flex-col gap-3 rounded-xl border p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-medium">Upload PDF</h2>
          {!compact ? (
            <p className="text-muted-foreground mt-1 text-sm leading-6">
              Add one PDF, up to 25 MB. The library refreshes after a successful upload.
            </p>
          ) : null}
        </div>
      </div>
      <div
        className="border-border hover:bg-muted/40 flex flex-col items-center gap-2 rounded-lg border border-dashed px-4 py-6 text-center transition-colors"
        onDragOver={(event) => {
          event.preventDefault();
        }}
        onDrop={(event) => {
          event.preventDefault();
          const files = Array.from(event.dataTransfer.files);
          chooseFile(files[0] ?? null, Math.max(0, files.length - 1));
        }}
      >
        <Upload className="text-muted-foreground size-5" aria-hidden />
        <p className="text-sm">Drag a PDF here, or choose a file.</p>
        <Button
          type="button"
          variant="outline"
          disabled={uploading}
          onClick={() => {
            inputRef.current?.click();
          }}
        >
          Choose PDF
        </Button>
        <input
          ref={inputRef}
          className="sr-only"
          type="file"
          accept="application/pdf,.pdf"
          aria-label="PDF file"
          onChange={(event) => {
            const files = Array.from(event.target.files ?? []);
            chooseFile(files[0] ?? null, Math.max(0, files.length - 1));
          }}
        />
      </div>
      {file ? (
        <div className="bg-muted/50 flex items-center gap-2 rounded-lg px-3 py-2 text-sm">
          <FileText className="size-4 shrink-0" aria-hidden />
          <span className="min-w-0 flex-1 truncate">{file.name}</span>
          <span className="text-muted-foreground shrink-0">{formatBytes(file.size)}</span>
          <button
            type="button"
            className="text-muted-foreground hover:text-foreground"
            aria-label="Remove selected file"
            disabled={uploading}
            onClick={() => {
              chooseFile(null);
              if (inputRef.current) {
                inputRef.current.value = "";
              }
            }}
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>
      ) : null}
      {validationError ? (
        <p className="text-destructive text-sm" role="alert">
          {validationError}
        </p>
      ) : null}
      {state.kind === "uploading" ? (
        <div className="flex flex-col gap-2" aria-live="polite">
          <div
            className="bg-muted h-1.5 overflow-hidden rounded-full"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(state.progress * 100)}
            aria-label="Upload progress"
          >
            <div
              className="bg-primary h-full transition-[width]"
              style={{ width: `${Math.round(state.progress * 100)}%` }}
            />
          </div>
          <p className="text-muted-foreground text-xs">{Math.round(state.progress * 100)}% uploaded</p>
        </div>
      ) : null}
      {state.kind === "success" ? (
        <p className="text-sm" role="status">
          Uploaded {state.name}.
        </p>
      ) : null}
      {state.kind === "cancelled" ? (
        <p className="text-muted-foreground text-sm" role="status">
          Upload cancelled.
        </p>
      ) : null}
      {state.kind === "error" ? (
        <div role="alert">
          <IntegrationNotice error={state.error} />
        </div>
      ) : null}
      <div className="flex gap-2">
        <Button type="button" disabled={!file || uploading} onClick={() => void startUpload()}>
          {uploading ? "Uploading…" : "Upload"}
        </Button>
        {state.kind === "error" && file ? (
          <Button type="button" variant="outline" onClick={() => void startUpload()}>
            Retry
          </Button>
        ) : null}
        {uploading ? (
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              abortRef.current?.abort();
            }}
          >
            Cancel
          </Button>
        ) : null}
      </div>
    </section>
  );
}

import { fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PdfUpload } from "@/components/upload/pdf-upload";
import { MissingEndpointError } from "@/lib/api/errors";
import { missingEndpoints } from "@/lib/api/endpoints";
import { renderWithQuery } from "@/test/render";

vi.mock("@/lib/api/documents", () => ({
  uploadDocument: vi.fn(),
}));

import { uploadDocument } from "@/lib/api/documents";

const uploadDocumentMock = vi.mocked(uploadDocument);

describe("pdf upload", () => {
  beforeEach(() => {
    uploadDocumentMock.mockReset();
  });

  it("rejects a non-PDF before calling the API", async () => {
    renderWithQuery(<PdfUpload />);

    const input = screen.getByLabelText("PDF file");
    fireEvent.change(input, {
      target: { files: [new File(["hello"], "notes.txt", { type: "text/plain" })] },
    });

    expect(await screen.findByText("Only PDF files can be uploaded.")).toBeInTheDocument();
    expect(uploadDocumentMock).not.toHaveBeenCalled();
  });

  it("shows the API failure and does not submit twice while uploading", async () => {
    const user = userEvent.setup();
    let rejectUpload: (error: unknown) => void = () => {};
    uploadDocumentMock.mockImplementation(
      () =>
        new Promise((_resolve, reject) => {
          rejectUpload = reject;
        }),
    );
    renderWithQuery(<PdfUpload />);

    await user.upload(
      screen.getByLabelText("PDF file"),
      new File(["%PDF"], "report.pdf", { type: "application/pdf" }),
    );
    const uploadButton = screen.getByRole("button", { name: "Upload" });
    await user.click(uploadButton);
    await user.click(uploadButton);

    expect(uploadDocumentMock).toHaveBeenCalledTimes(1);
    rejectUpload(new MissingEndpointError(missingEndpoints.uploadDocument, "Route not found"));

    expect(await screen.findByText("POST /api/documents/upload is not available.")).toBeInTheDocument();
    expect(screen.getByText("Route not found")).toBeInTheDocument();
  });

  it("shows server-driven progress and waits to report success", async () => {
    const user = userEvent.setup();
    let resolveUpload: () => void = () => {};
    uploadDocumentMock.mockImplementation(
      (_file, options) =>
        new Promise((resolve) => {
          options?.onProgress?.(1);
          resolveUpload = () => {
            resolve({
              id: "doc-1",
              filename: "report.pdf",
              size: 5,
              checksum: "abc",
              status: "UPLOADED",
              createdAt: "2026-12-12T10:00:00.000Z",
            });
          };
        }),
    );
    renderWithQuery(<PdfUpload />);

    await user.upload(
      screen.getByLabelText("PDF file"),
      new File(["%PDF"], "report.pdf", { type: "application/pdf" }),
    );
    await user.click(screen.getByRole("button", { name: "Upload" }));

    expect(await screen.findByText("99% uploaded")).toBeInTheDocument();
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "99");
    expect(screen.queryByText("Uploaded report.pdf.")).not.toBeInTheDocument();

    resolveUpload();
    expect(await screen.findByText("Uploaded report.pdf.")).toBeInTheDocument();
  });

  it("retries a failed upload", async () => {
    const user = userEvent.setup();
    uploadDocumentMock.mockRejectedValueOnce(new Error("Network error"));
    renderWithQuery(<PdfUpload />);

    await user.upload(
      screen.getByLabelText("PDF file"),
      new File(["%PDF"], "report.pdf", { type: "application/pdf" }),
    );
    await user.click(screen.getByRole("button", { name: "Upload" }));
    expect(await screen.findByText("Network error")).toBeInTheDocument();

    uploadDocumentMock.mockResolvedValueOnce({
      id: "doc-1",
      filename: "report.pdf",
      size: 5,
      checksum: "abc",
      status: "UPLOADED",
      createdAt: "2026-12-12T10:00:00.000Z",
    });
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("Uploaded report.pdf.")).toBeInTheDocument();
    expect(uploadDocumentMock).toHaveBeenCalledTimes(2);
  });
});

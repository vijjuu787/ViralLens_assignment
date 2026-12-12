import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { DocumentBrowser } from "@/components/documents/document-browser";
import type { DocumentListItem } from "@/lib/documents";
import { renderWithQuery } from "@/test/render";

const documents: DocumentListItem[] = [
  {
    id: "doc-1",
    title: "Quarterly report",
    originalFileName: "q3-report.pdf",
    mimeType: "application/pdf",
    fileSize: "2048",
    checksum: "abc",
    activeVersionId: null,
    errorMessage: null,
    status: "READY",
    pageCount: 12,
    progress: null,
    createdAt: "2026-03-02T10:00:00.000Z",
    updatedAt: "2026-03-02T10:00:00.000Z",
  },
  {
    id: "doc-2",
    title: "Notes",
    originalFileName: "notes.pdf",
    mimeType: "application/pdf",
    fileSize: "512",
    checksum: "def",
    activeVersionId: null,
    errorMessage: null,
    status: "PROCESSING",
    pageCount: null,
    progress: 40,
    createdAt: "2026-04-01T10:00:00.000Z",
    updatedAt: "2026-04-01T10:00:00.000Z",
  },
];

function renderBrowser(overrides?: Partial<Parameters<typeof DocumentBrowser>[0]>) {
  return renderWithQuery(
    <DocumentBrowser
      documents={documents}
      isLoading={false}
      error={null}
      onRetry={vi.fn()}
      onDelete={vi.fn()}
      deletingId={null}
      deleteError={null}
      {...overrides}
    />,
  );
}

describe("document list", () => {
  it("renders filenames, status, pages, and progress", () => {
    renderBrowser();
    expect(screen.getAllByText("q3-report.pdf").length).toBeGreaterThan(0);
    expect(screen.getAllByText("notes.pdf").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Completed").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Processing").length).toBeGreaterThan(0);
    expect(screen.getAllByText("12").length).toBeGreaterThan(0);
    expect(screen.getAllByText("40%").length).toBeGreaterThan(0);
  });

  it("filters by name", async () => {
    const user = userEvent.setup();
    renderBrowser();
    await user.type(screen.getByLabelText("Search documents"), "notes");
    expect(screen.queryByText("q3-report.pdf")).not.toBeInTheDocument();
    expect(screen.getAllByText("notes.pdf").length).toBeGreaterThan(0);
  });

  it("shows loading and empty states", () => {
    const { rerender } = renderBrowser({ isLoading: true, documents: [] });
    expect(screen.getByText("Loading documents")).toBeInTheDocument();

    rerender(
      <DocumentBrowser
        documents={[]}
        isLoading={false}
        error={null}
        onRetry={vi.fn()}
        onDelete={vi.fn()}
        deletingId={null}
        deleteError={null}
      />,
    );
    expect(screen.getByText("No documents yet")).toBeInTheDocument();
  });

  it("asks for confirmation before deleting", async () => {
    const user = userEvent.setup();
    const onDelete = vi.fn();
    renderBrowser({ onDelete });

    const row = screen.getAllByRole("row").find((item) => within(item).queryByText("q3-report.pdf"));
    if (!row) {
      throw new Error("Expected the quarterly report row");
    }
    await user.click(within(row).getByRole("button", { name: "Delete" }));
    expect(onDelete).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog", { name: "Delete this PDF?" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Delete document" }));
    expect(onDelete).toHaveBeenCalledWith("doc-1");
  });
});

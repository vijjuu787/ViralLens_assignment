import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { PdfControls } from "@/components/pdf-viewer/pdf-controls";
import { renderWithQuery } from "@/test/render";

describe("pdf controls", () => {
  it("moves to the next and previous page", async () => {
    const onPageChange = vi.fn();
    const user = userEvent.setup();
    renderWithQuery(
      <PdfControls
        title="q3-report.pdf"
        page={2}
        numPages={5}
        zoom={1}
        onPageChange={onPageChange}
        onZoomIn={vi.fn()}
        onZoomOut={vi.fn()}
      />,
    );

    expect(screen.getByText("Page 2 of 5")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Next page" }));
    await user.click(screen.getByRole("button", { name: "Previous page" }));
    expect(onPageChange).toHaveBeenNthCalledWith(1, 3);
    expect(onPageChange).toHaveBeenNthCalledWith(2, 1);
  });

  it("disables navigation on a single-page document", () => {
    renderWithQuery(
      <PdfControls
        title="notes.pdf"
        page={1}
        numPages={1}
        zoom={1}
        onPageChange={vi.fn()}
        onZoomIn={vi.fn()}
        onZoomOut={vi.fn()}
      />,
    );
    expect(screen.getByRole("button", { name: "Next page" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Previous page" })).toBeDisabled();
  });
});

import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { CitationCard } from "@/components/citations/citation-card";
import { readCitationTarget, type Citation } from "@/lib/citations";
import { renderWithQuery } from "@/test/render";

const citation: Citation = {
  reference: 2,
  documentId: "doc-1",
  documentName: "q3-report.pdf",
  pageNumber: 4,
  snippet: "Revenue increased.",
  boundingBoxes: [{ pageNumber: 4, x: 0.1, y: 0.2, width: 0.3, height: 0.05 }],
};

describe("citation navigation", () => {
  it("links to the cited document page and stores the highlight", async () => {
    const user = userEvent.setup();
    renderWithQuery(<CitationCard citation={citation} />);

    const link = screen.getByRole("link");
    expect(link).toHaveAttribute("href", "/documents/doc-1?page=4");
    expect(screen.getByText("Revenue increased.")).toBeInTheDocument();
    expect(screen.getByText("2")).toBeInTheDocument();

    await user.click(link);
    expect(readCitationTarget("doc-1")).toMatchObject({
      pageNumber: 4,
      snippet: "Revenue increased.",
    });
  });

  it("does not invent a link when the page is missing", () => {
    renderWithQuery(
      <CitationCard citation={{ ...citation, pageNumber: null, documentId: null, boundingBoxes: [] }} />,
    );
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.getByText("Page not provided")).toBeInTheDocument();
  });
});

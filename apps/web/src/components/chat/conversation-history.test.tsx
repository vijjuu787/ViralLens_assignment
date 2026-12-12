import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ConversationHistory } from "@/components/chat/conversation-history";
import { MissingEndpointError } from "@/lib/api/errors";
import { missingEndpoints } from "@/lib/api/endpoints";
import { renderWithQuery } from "@/test/render";

const baseProps = {
  conversations: [],
  isLoading: false,
  error: null,
  onRetry: vi.fn(),
  onDelete: vi.fn(),
  deletingId: null,
  deleteError: null,
};

describe("conversation history states", () => {
  it("shows a loading state", () => {
    renderWithQuery(<ConversationHistory {...baseProps} isLoading />);
    expect(screen.getByText("Loading conversations")).toBeInTheDocument();
  });

  it("shows an empty state", () => {
    renderWithQuery(<ConversationHistory {...baseProps} />);
    expect(screen.getByText("No conversations yet")).toBeInTheDocument();
  });

  it("shows the missing list API instead of an empty history", () => {
    renderWithQuery(
      <ConversationHistory
        {...baseProps}
        error={new MissingEndpointError(missingEndpoints.listConversations, "Route not found")}
      />,
    );
    expect(screen.getByText("Chat history is not available")).toBeInTheDocument();
    expect(screen.getByText("GET /api/conversations is not available.")).toBeInTheDocument();
  });
});

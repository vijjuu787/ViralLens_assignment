import { beforeEach, describe, expect, it, vi } from "vitest";
import { MissingEndpointError } from "@/lib/api/errors";
import { submitChatMessage } from "@/lib/chat";
import { httpError } from "@/test/http";

vi.mock("@/lib/api/client", () => ({
  api: {
    post: vi.fn(),
    get: vi.fn(),
    delete: vi.fn(),
    head: vi.fn(),
  },
  apiBaseUrl: "http://localhost:5000",
}));

import { api } from "@/lib/api/client";

const post = vi.mocked(api.post);

describe("submitChatMessage", () => {
  beforeEach(() => {
    post.mockReset();
  });

  it("does not call the API for an empty message", async () => {
    await expect(
      submitChatMessage({ conversationId: null, documentId: "doc-1", content: "  " }),
    ).rejects.toThrow(/question/);
    expect(post).not.toHaveBeenCalled();
  });

  it("reports a missing conversation API instead of inventing a reply", async () => {
    post.mockRejectedValue(httpError(404, "Route not found"));

    await expect(
      submitChatMessage({
        conversationId: null,
        documentId: "6d9f4d4e-6e3e-4f1a-9c1a-0a0a0a0a0a0a",
        content: "Summarize this document.",
      }),
    ).rejects.toBeInstanceOf(MissingEndpointError);

    expect(post).toHaveBeenCalledTimes(1);
    expect(post).toHaveBeenCalledWith("/api/conversations", {
      documentId: "6d9f4d4e-6e3e-4f1a-9c1a-0a0a0a0a0a0a",
      title: "Summarize this document.",
    });
  });
});

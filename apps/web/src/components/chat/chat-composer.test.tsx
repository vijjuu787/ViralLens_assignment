import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ChatComposer } from "@/components/chat/chat-composer";
import { renderWithQuery } from "@/test/render";

describe("chat message submission", () => {
  it("does not send an empty message", async () => {
    const onSubmit = vi.fn();
    const user = userEvent.setup();
    renderWithQuery(
      <ChatComposer value="   " onChange={vi.fn()} onSubmit={onSubmit} />,
    );

    await user.click(screen.getByRole("button", { name: "Send" }));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("submits the trimmed question", async () => {
    const onSubmit = vi.fn();
    const user = userEvent.setup();
    renderWithQuery(
      <ChatComposer value="Summarize this document." onChange={vi.fn()} onSubmit={onSubmit} />,
    );

    await user.click(screen.getByRole("button", { name: "Send" }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });
});

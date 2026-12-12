"use client";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { MAX_MESSAGE_LENGTH } from "@/lib/chat";

export function ChatComposer({
  value,
  onChange,
  onSubmit,
  disabled,
  pending,
  errorMessage,
  onRetry,
}: {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  disabled?: boolean;
  pending?: boolean;
  errorMessage?: string | null;
  onRetry?: () => void;
}) {
  const trimmed = value.trim();
  const tooLong = trimmed.length > MAX_MESSAGE_LENGTH;

  return (
    <form
      className="border-t bg-background px-4 py-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (!trimmed || tooLong || disabled || pending) {
          return;
        }
        onSubmit();
      }}
    >
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-2">
        <Textarea
          value={value}
          aria-label="Message"
          placeholder="Ask a question about this document"
          disabled={disabled || pending}
          onChange={(event) => {
            onChange(event.target.value);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              if (!trimmed || tooLong || disabled || pending) {
                return;
              }
              onSubmit();
            }
          }}
        />
        {tooLong ? (
          <p className="text-destructive text-sm" role="alert">
            Messages must be {MAX_MESSAGE_LENGTH} characters or fewer.
          </p>
        ) : null}
        {errorMessage ? (
          <div className="flex flex-wrap items-center gap-2" role="alert">
            <p className="text-destructive text-sm">{errorMessage}</p>
            {onRetry ? (
              <Button type="button" variant="outline" size="sm" onClick={onRetry}>
                Retry
              </Button>
            ) : null}
          </div>
        ) : null}
        <div className="flex items-center justify-between gap-3">
          <p className="text-muted-foreground text-xs">Enter to send. Shift+Enter for a new line.</p>
          <Button type="submit" disabled={!trimmed || tooLong || disabled || pending}>
            {pending ? "Sending…" : "Send"}
          </Button>
        </div>
      </div>
    </form>
  );
}

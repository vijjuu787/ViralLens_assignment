"use client";

import type { Components } from "react-markdown";
import ReactMarkdown from "react-markdown";

const components: Components = {
  a: ({ href, children }) => {
    if (!href || !/^https?:\/\//i.test(href)) {
      return <span>{children}</span>;
    }
    return (
      <a href={href} target="_blank" rel="noreferrer noopener" className="underline underline-offset-2">
        {children}
      </a>
    );
  },
  img: () => null,
  p: ({ children }) => <p className="mb-2 last:mb-0">{children}</p>,
  ul: ({ children }) => <ul className="mb-2 list-disc pl-5 last:mb-0">{children}</ul>,
  ol: ({ children }) => <ol className="mb-2 list-decimal pl-5 last:mb-0">{children}</ol>,
  code: ({ children }) => <code className="bg-muted rounded px-1 py-0.5 text-[0.85em]">{children}</code>,
  pre: ({ children }) => (
    <pre className="bg-muted my-2 overflow-x-auto rounded-lg p-3 text-xs last:mb-0">{children}</pre>
  ),
};

export function MarkdownMessage({ content }: { content: string }) {
  return (
    <div className="text-sm leading-6">
      <ReactMarkdown components={components}>{content}</ReactMarkdown>
    </div>
  );
}

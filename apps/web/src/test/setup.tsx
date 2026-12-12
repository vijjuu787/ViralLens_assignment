import { cleanup } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { afterEach, beforeEach, vi } from "vitest";
import type { AnchorHTMLAttributes, ReactNode } from "react";
import { navigation } from "./navigation";

vi.mock("next/navigation", async () => {
  const { navigation: nav } = await import("./navigation");
  return {
    useRouter: () => ({
      push: nav.push,
      replace: nav.replace,
      prefetch: vi.fn(),
    }),
    usePathname: () => nav.pathname,
    useParams: () => nav.params,
    useSearchParams: () => nav.searchParams,
  };
});

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...props
  }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; children?: ReactNode }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

afterEach(() => {
  cleanup();
});

beforeEach(() => {
  navigation.push.mockReset();
  navigation.replace.mockReset();
  navigation.pathname = "/";
  navigation.params = {};
  navigation.searchParams = new URLSearchParams();
  sessionStorage.clear();
});

if (!Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = () => {};
}

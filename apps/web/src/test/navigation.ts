import { vi } from "vitest";

export const navigation = {
  pathname: "/",
  params: {} as Record<string, string>,
  searchParams: new URLSearchParams(),
  push: vi.fn(),
  replace: vi.fn(),
};

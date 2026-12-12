import { screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthGate } from "@/components/auth/auth-gate";
import { renderWithQuery } from "@/test/render";
import { httpError } from "@/test/http";
import { navigation } from "@/test/navigation";

vi.mock("@/lib/api/auth", () => ({
  getCurrentUser: vi.fn(),
}));

import { getCurrentUser } from "@/lib/api/auth";

const getCurrentUserMock = vi.mocked(getCurrentUser);

describe("protected routes", () => {
  beforeEach(() => {
    getCurrentUserMock.mockReset();
  });

  it("redirects signed-out visitors away from private pages", async () => {
    getCurrentUserMock.mockRejectedValue(httpError(401, "Authentication required"));

    renderWithQuery(
      <AuthGate mode="user">
        <p>Private dashboard</p>
      </AuthGate>,
    );

    expect(screen.getByText("Private dashboard").closest("[hidden]")).not.toBeNull();
    await waitFor(() => {
      expect(navigation.replace).toHaveBeenCalledWith("/login");
    });
  });

  it("redirects a signed-in visitor away from login", async () => {
    getCurrentUserMock.mockResolvedValue({
      id: "user-1",
      name: "Ada Lovelace",
      email: "ada@example.com",
    });

    renderWithQuery(
      <AuthGate mode="guest">
        <p>Login form</p>
      </AuthGate>,
    );

    await waitFor(() => {
      expect(navigation.replace).toHaveBeenCalledWith("/dashboard");
    });
    expect(screen.getByText("Login form").closest("[hidden]")).not.toBeNull();
  });
});

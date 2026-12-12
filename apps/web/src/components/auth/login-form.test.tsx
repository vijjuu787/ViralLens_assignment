import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LoginForm } from "@/components/auth/login-form";
import { renderWithQuery } from "@/test/render";
import { navigation } from "@/test/navigation";

vi.mock("@/lib/api/auth", () => ({
  login: vi.fn(),
}));

import { login } from "@/lib/api/auth";

const loginMock = vi.mocked(login);

describe("login form", () => {
  beforeEach(() => {
    loginMock.mockReset();
  });

  it("shows validation errors and does not submit an empty form", async () => {
    const user = userEvent.setup();
    renderWithQuery(<LoginForm />);

    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByText("Email is required")).toBeInTheDocument();
    expect(screen.getByText("Password is required")).toBeInTheDocument();
    expect(loginMock).not.toHaveBeenCalled();
  });

  it("signs in and opens the dashboard", async () => {
    loginMock.mockResolvedValue({ id: "user-1", name: "Ada", email: "ada@example.com" });
    const user = userEvent.setup();
    renderWithQuery(<LoginForm />);

    await user.type(screen.getByLabelText("Email"), "ada@example.com");
    await user.type(screen.getByLabelText("Password"), "Password1!");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    await waitFor(() => {
      expect(loginMock.mock.calls[0]?.[0]).toEqual({
        email: "ada@example.com",
        password: "Password1!",
      });
    });
    await waitFor(() => {
      expect(navigation.push).toHaveBeenCalledWith("/dashboard");
    });
  });
});

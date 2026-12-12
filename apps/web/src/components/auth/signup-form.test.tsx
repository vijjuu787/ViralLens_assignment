import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SignupForm } from "@/components/auth/signup-form";
import { renderWithQuery } from "@/test/render";

vi.mock("@/lib/api/auth", () => ({
  signup: vi.fn(),
}));

import { signup } from "@/lib/api/auth";

const signupMock = vi.mocked(signup);

describe("signup form", () => {
  beforeEach(() => {
    signupMock.mockReset();
  });

  it("requires the password rules and a matching confirmation", async () => {
    const user = userEvent.setup();
    renderWithQuery(<SignupForm />);

    await user.type(screen.getByLabelText("Name"), "Ada Lovelace");
    await user.type(screen.getByLabelText("Email"), "ada@example.com");
    await user.type(screen.getByLabelText("Password"), "short");
    await user.type(screen.getByLabelText("Confirm password"), "short");
    await user.click(screen.getByRole("button", { name: "Create account" }));

    expect(await screen.findByText("Password must be at least 10 characters")).toBeInTheDocument();
    expect(signupMock).not.toHaveBeenCalled();
  });

  it("shows an error when the confirmation does not match", async () => {
    const user = userEvent.setup();
    renderWithQuery(<SignupForm />);

    await user.type(screen.getByLabelText("Name"), "Ada Lovelace");
    await user.type(screen.getByLabelText("Email"), "ada@example.com");
    await user.type(screen.getByLabelText("Password"), "Password1!");
    await user.type(screen.getByLabelText("Confirm password"), "Password2!");
    await user.click(screen.getByRole("button", { name: "Create account" }));

    expect(await screen.findByText("Passwords do not match")).toBeInTheDocument();
    expect(signupMock).not.toHaveBeenCalled();
  });
});

import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { authContent } from "@/content/auth";

const signUp = vi.fn();
const resendConfirmation = vi.fn();
vi.mock("../actions", () => ({
  signUp: (...a: unknown[]) => signUp(...a),
  resendConfirmation: (...a: unknown[]) => resendConfirmation(...a),
  logIn: vi.fn(),
  sendMagicLink: vi.fn(),
}));

const { AuthForm } = await import("./auth-form");
const { CheckEmail, RESEND_COOLDOWN_SECONDS } = await import("./check-email");

afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe("sign-up confirmation", () => {
  it("replaces the form with a 'check your email' panel naming the address", async () => {
    signUp.mockResolvedValue({ ok: true, data: { confirmEmail: true } });
    render(<AuthForm mode="signup" />);
    fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "Sam" } });
    fireEvent.change(screen.getByLabelText("Work email"), { target: { value: "Sam@Example.com " } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "long-enough-1" } });
    fireEvent.click(screen.getByRole("button", { name: authContent.signup.submit }));

    expect(await screen.findByRole("heading", { name: authContent.checkEmail.title })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("sam@example.com");
    expect(screen.queryByLabelText("Password")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: authContent.checkEmail.useDifferent }));
    expect(screen.getByLabelText("Work email")).toBeInTheDocument();
  });

  it("allows a resend only after the cooldown, then reports the result", async () => {
    vi.useFakeTimers();
    resendConfirmation.mockResolvedValue({ ok: true });
    render(<CheckEmail email="sam@example.com" next="/invite/abc" onUseDifferent={() => undefined} />);

    const button = screen.getByRole("button", {
      name: authContent.checkEmail.resendIn(RESEND_COOLDOWN_SECONDS),
    });
    expect(button).toBeDisabled();
    for (let i = 0; i < RESEND_COOLDOWN_SECONDS; i++) {
      await act(async () => {
        vi.advanceTimersByTime(1000);
      });
    }
    vi.useRealTimers();
    const ready = screen.getByRole("button", { name: authContent.checkEmail.resend });
    expect(ready).toBeEnabled();
    fireEvent.click(ready);

    await waitFor(() =>
      expect(resendConfirmation).toHaveBeenCalledWith({ email: "sam@example.com", next: "/invite/abc" }),
    );
    expect(await screen.findByText(authContent.checkEmail.resent)).toBeInTheDocument();
  });
});

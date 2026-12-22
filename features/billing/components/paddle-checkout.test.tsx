import { afterEach, describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";

// next/script: run onReady straight away, as if Paddle.js had loaded.
vi.mock("next/script", () => ({
  default: ({ onReady }: { onReady?: () => void }) => {
    onReady?.();
    return null;
  },
}));
const { PaddleCheckout } = await import("./paddle-checkout");

const paddle = { Environment: { set: vi.fn() }, Initialize: vi.fn() };
afterEach(() => {
  vi.clearAllMocks();
  delete (window as unknown as { Paddle?: unknown }).Paddle;
});
const mount = (props: { environment: "sandbox" | "production"; customerId: string | null }) => {
  (window as unknown as { Paddle: typeof paddle }).Paddle = paddle;
  render(<PaddleCheckout token="live_x" successPath="/app/settings/billing?checkout=success" {...props} />);
  return paddle.Initialize.mock.calls[0]![0] as Record<string, unknown>;
};

describe("PaddleCheckout", () => {
  it("live: no sandbox switch, and pwCustomer carries the Paddle customer id for Retain", () => {
    const options = mount({ environment: "production", customerId: "ctm_01abc" });
    expect(paddle.Environment.set).not.toHaveBeenCalled();
    expect(options).toMatchObject({ token: "live_x", pwCustomer: { id: "ctm_01abc" } });
  });

  it("first purchase: no pwCustomer; sandbox: switches Paddle.js to the sandbox", () => {
    const options = mount({ environment: "sandbox", customerId: null });
    expect(paddle.Environment.set).toHaveBeenCalledWith("sandbox");
    expect(options).not.toHaveProperty("pwCustomer");
  });
});

import { describe, expect, it, vi } from "vitest";
import { render, waitFor } from "@testing-library/react";

const refresh = vi.fn();
vi.mock("@/features/documents/hooks/use-throttled-refresh", () => ({ useThrottledRefresh: () => refresh }));

const on = vi.fn();
let subscribed: ((status: string) => void) | undefined;
const channel = {
  on: (...args: unknown[]) => {
    on(...args);
    return channel;
  },
  subscribe: (cb: (status: string) => void) => {
    subscribed = cb;
    return channel;
  },
};
vi.mock("@/lib/supabase/client", () => ({
  createSupabaseBrowserClient: () => ({
    auth: { getSession: async () => ({ data: { session: { access_token: "token" } } }) },
    realtime: { setAuth: vi.fn(async () => undefined) },
    channel: () => channel,
    removeChannel: vi.fn(),
  }),
}));

const { RealtimeRefresh } = await import("./realtime-refresh");

describe("RealtimeRefresh", () => {
  it("listens to each table for this org and refreshes once the subscription is live", async () => {
    render(<RealtimeRefresh orgId="o1" tables={["reports", "report_batches"]} active={false} />);
    await waitFor(() => expect(subscribed).toBeDefined());
    expect(on).toHaveBeenCalledTimes(2);
    expect(on.mock.calls[0]![1]).toMatchObject({ table: "reports", filter: "org_id=eq.o1" });

    expect(refresh).not.toHaveBeenCalled();
    subscribed!("SUBSCRIBED");
    // Catches changes that happened between the server render and the subscription (e.g. a fast report render).
    expect(refresh).toHaveBeenCalledTimes(1);
  });
});

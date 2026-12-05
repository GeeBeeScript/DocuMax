import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { DemoLauncher } from "@/components/marketing/demo-launcher";
import { tryDemoCopy } from "@/content/try-demo";
import { DemoBanner } from "./demo-banner";
import { DemoSeedingRefresh } from "./demo-seeding-refresh";

vi.mock("@/components/app/realtime-refresh", () => ({
  RealtimeRefresh: ({ tables }: { tables: string[] }) => (
    <span data-testid="refresh">{tables.join(",")}</span>
  ),
}));

describe("DemoLauncher", () => {
  it("posts the chosen workspace kind to /demo/start", () => {
    const { container } = render(<DemoLauncher />);
    const forms = container.querySelectorAll("form");
    expect(forms).toHaveLength(2);
    const kinds = [...forms].map((f) => {
      expect(f.getAttribute("action")).toBe("/demo/start");
      expect(f.getAttribute("method")).toBe("post");
      return (f.querySelector('input[name="kind"]') as HTMLInputElement).value;
    });
    expect(kinds).toEqual(["property", "job"]);
    expect(screen.getByRole("button", { name: "Open the contractor demo" })).toBeInTheDocument();
  });

  it("explains an error", () => {
    render(<DemoLauncher error="busy" />);
    expect(screen.getByRole("alert")).toHaveTextContent(tryDemoCopy.page.errors.busy);
  });
});

describe("DemoBanner", () => {
  it("says when the workspace goes and offers sign-up", () => {
    const expiresAt = new Date(Date.now() + 5.5 * 3_600_000).toISOString();
    render(<DemoBanner expiresAt={expiresAt} onLeave={vi.fn()} />);
    const banner = screen.getByRole("region", { name: tryDemoCopy.banner.label });
    expect(banner).toHaveTextContent("about 6 hours");
    expect(within(banner).getByRole("button", { name: tryDemoCopy.banner.cta })).toBeInTheDocument();
  });

  it("never shows less than an hour", () => {
    render(<DemoBanner expiresAt={new Date(Date.now() - 60_000).toISOString()} onLeave={vi.fn()} />);
    expect(screen.getByRole("region")).toHaveTextContent("within the hour");
  });
});

describe("DemoSeedingRefresh", () => {
  const demo = { id: "o1", entity_kind: "property" as const, demo_expires_at: "2026-12-06T00:00:00Z" };

  it("follows new documents while the samples are still arriving", () => {
    render(<DemoSeedingRefresh org={demo} documentCount={2} />);
    expect(screen.getByTestId("refresh")).toHaveTextContent("documents");
  });

  it("does nothing once seeded, or for a regular organization", () => {
    const { container } = render(<DemoSeedingRefresh org={demo} documentCount={5} />);
    expect(container).toBeEmptyDOMElement();
    const regular = render(<DemoSeedingRefresh org={{ ...demo, demo_expires_at: null }} documentCount={0} />);
    expect(regular.container).toBeEmptyDOMElement();
  });
});

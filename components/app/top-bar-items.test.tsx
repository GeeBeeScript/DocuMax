import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

const pathname = vi.hoisted(() => ({ value: "/app" }));
vi.mock("next/navigation", () => ({ usePathname: () => pathname.value }));
const { SectionTitle, sectionFor } = await import("./section-title");
const { ReviewInboxButton } = await import("./review-inbox-button");

describe("SectionTitle", () => {
  it("picks the most specific section for the path", () => {
    expect(sectionFor("/app")?.href).toBe("/app");
    expect(sectionFor("/app/documents/123")?.href).toBe("/app/documents");
    expect(sectionFor("/app/settings/billing")?.href).toBe("/app/settings/billing");
    expect(sectionFor("/app/checkout")).toBeNull();
  });

  it("uses the org's entity wording", () => {
    pathname.value = "/app/entities/abc";
    const { rerender } = render(<SectionTitle entityKind="job" />);
    expect(screen.getByText("Jobs")).toBeInTheDocument();
    rerender(<SectionTitle entityKind="property" />);
    expect(screen.getByText("Properties")).toBeInTheDocument();
  });
});

describe("ReviewInboxButton", () => {
  it("links to the queue with a count badge and an accessible label", () => {
    render(<ReviewInboxButton count={3} />);
    const link = screen.getByRole("link", { name: "Review queue, 3 waiting" });
    expect(link).toHaveAttribute("href", "/app/review");
    expect(link).toHaveTextContent("3");
  });

  it("hides the badge when nothing waits and caps large counts", () => {
    const { rerender } = render(<ReviewInboxButton count={0} />);
    expect(screen.getByRole("link", { name: "Review queue, nothing waiting" })).toHaveTextContent("");
    rerender(<ReviewInboxButton count={240} />);
    expect(screen.getByRole("link")).toHaveTextContent("99+");
  });
});

import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { Hero } from "@/components/marketing/hero";
import { HeroDocuments } from "@/components/marketing/visuals/hero-documents";
import { ReceiptMock } from "@/components/marketing/visuals/receipt-mock";
import { ScannedBillMock } from "@/components/marketing/visuals/scanned-bill-mock";
import { demoReceipt, demoUtilityBill } from "@/content/demo";
import { homeHero } from "@/content/marketing";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

describe("HeroDocuments", () => {
  it("is decorative (hidden from assistive tech, not interactive)", () => {
    const { container } = render(<HeroDocuments />);
    const root = container.firstElementChild!;
    expect(root).toHaveAttribute("aria-hidden", "true");
    expect(root.className).toContain("pointer-events-none");
  });

  it("pins at least three items to each edge on desktop", () => {
    const { container } = render(<HeroDocuments />);
    const edges = container.querySelector("[data-hero-edges]")!;
    expect(edges.querySelectorAll('[data-side="left"]').length).toBeGreaterThanOrEqual(3);
    expect(edges.querySelectorAll('[data-side="right"]').length).toBeGreaterThanOrEqual(3);
  });

  it("animates in on first render with a stagger and a resting tilt", () => {
    const { container } = render(<HeroDocuments />);
    const pinned = [...container.querySelectorAll<HTMLElement>("[data-hero-edges] [data-side]")];
    for (const el of pinned) {
      expect(el.className).toContain("motion-safe:animate-doc-in");
      expect(el.style.getPropertyValue("--tilt")).toMatch(/deg$/);
    }
    const delays = new Set(pinned.map((el) => el.style.animationDelay));
    expect(delays.size).toBeGreaterThan(3);
  });
});

describe("Hero with a backdrop", () => {
  it("renders the backdrop behind the copy on a board surface", () => {
    const { container } = render(<Hero content={homeHero} backdrop={<div data-testid="backdrop" />} />);
    expect(container.querySelector("section")!.className).toContain("bg-board");
    expect(screen.getByTestId("backdrop")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(homeHero.title.marked);
  });
});

describe("document mocks", () => {
  it("ReceiptMock shows store, line items and total", () => {
    render(<ReceiptMock {...demoReceipt} />);
    expect(screen.getByText(demoReceipt.store)).toBeInTheDocument();
    expect(screen.getByText(demoReceipt.items[0].name)).toBeInTheDocument();
    expect(screen.getByText("$40.42")).toBeInTheDocument();
  });

  it("ScannedBillMock shows provider, amount due and a PAID stamp", () => {
    render(<ScannedBillMock {...demoUtilityBill} />);
    expect(screen.getByText(demoUtilityBill.provider)).toBeInTheDocument();
    expect(screen.getByText("$218.75")).toBeInTheDocument();
    expect(screen.getByText("PAID")).toBeInTheDocument();
  });
});

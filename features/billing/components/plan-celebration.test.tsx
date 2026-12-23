import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { billingCopy } from "@/content/app";

const reduce = vi.hoisted(() => ({ value: false }));
vi.mock("motion/react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("motion/react")>()),
  useReducedMotion: () => reduce.value,
}));
const { PlanCelebration } = await import("./plan-celebration");

describe("PlanCelebration", () => {
  it("announces the new plan with what it unlocks and the next step", () => {
    render(<PlanCelebration planName="Pro" documentsPerMonth={500} seats={5} />);
    expect(screen.getByRole("status")).toHaveAccessibleName("Welcome to Pro!");
    expect(screen.getByText("500 documents a month")).toBeInTheDocument();
    expect(screen.getByText("5 team seats")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: billingCopy.celebration.cta })).toHaveAttribute(
      "href",
      "/app/documents",
    );
    expect(document.querySelectorAll("[data-slot=confetti-piece]").length).toBeGreaterThan(0);
  });

  it("skips the confetti for people who prefer reduced motion, and handles unlimited plans", () => {
    reduce.value = true;
    render(<PlanCelebration planName="Enterprise" documentsPerMonth={null} seats={null} />);
    expect(document.querySelectorAll("[data-slot=confetti-piece]")).toHaveLength(0);
    expect(screen.getByText("Unlimited documents a month")).toBeInTheDocument();
    expect(screen.getByText("Unlimited team seats")).toBeInTheDocument();
    reduce.value = false;
  });
});

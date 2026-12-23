import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { ComponentType } from "react";
import {
  CardGridSkeleton,
  FormSkeleton,
  LoadingPage,
  PageHeaderSkeleton,
  Skeleton,
  TableSkeleton,
} from "./skeleton";
import Loading0 from "@/app/app/loading";
import Loading1 from "@/app/app/documents/loading";
import Loading2 from "@/app/app/documents/[id]/loading";
import Loading3 from "@/app/app/entities/loading";
import Loading4 from "@/app/app/entities/[id]/loading";
import Loading5 from "@/app/app/review/loading";
import Loading6 from "@/app/app/review/[id]/loading";
import Loading7 from "@/app/app/reports/loading";
import Loading8 from "@/app/app/data/loading";
import Loading9 from "@/app/app/settings/loading";
import Loading10 from "@/app/app/settings/members/loading";
import Loading11 from "@/app/app/settings/audit/loading";
import Loading12 from "@/app/app/settings/billing/loading";

describe("skeletons", () => {
  it("LoadingPage announces the wait politely and hides the placeholders", () => {
    render(
      <LoadingPage label="Loading documents…">
        <PageHeaderSkeleton actions={1} />
        <Skeleton className="h-4" />
      </LoadingPage>,
    );
    const status = screen.getByRole("status");
    expect(status).toHaveAttribute("aria-busy", "true");
    expect(status).toHaveAttribute("aria-live", "polite");
    expect(status).toHaveTextContent("Loading documents…");
    for (const el of status.querySelectorAll("[data-slot=skeleton]")) {
      expect(el.closest("[aria-hidden=true]")).not.toBeNull();
    }
  });

  it("TableSkeleton draws the requested rows and columns", () => {
    const { container } = render(<TableSkeleton rows={3} columns={4} />);
    const rows = container.querySelectorAll("[data-slot=skeleton-row]");
    expect(rows).toHaveLength(3);
    expect(rows[0]!.querySelectorAll("[data-slot=skeleton]")).toHaveLength(4);
  });

  it("CardGridSkeleton and FormSkeleton draw the requested counts", () => {
    const cards = render(<CardGridSkeleton count={5} />);
    expect(cards.container.querySelectorAll("[data-slot=skeleton-card]")).toHaveLength(5);
    const form = render(<FormSkeleton fields={3} />);
    expect(form.container.querySelectorAll("[data-slot=skeleton-field]")).toHaveLength(3);
  });
});

// Every app route has an instant placeholder that tells screen readers what is loading.
const routes: [string, ComponentType][] = [
  ["/", Loading0],
  ["/documents", Loading1],
  ["/documents/[id]", Loading2],
  ["/entities", Loading3],
  ["/entities/[id]", Loading4],
  ["/review", Loading5],
  ["/review/[id]", Loading6],
  ["/reports", Loading7],
  ["/data", Loading8],
  ["/settings", Loading9],
  ["/settings/members", Loading10],
  ["/settings/audit", Loading11],
  ["/settings/billing", Loading12],
];

describe("route loading states", () => {
  it.each(routes)("%s renders a labelled status", (_, Loading) => {
    render(<Loading />);
    const status = screen.getByRole("status");
    expect(status.textContent?.trim().length).toBeGreaterThan(3);
  });
});

import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NavigationProgress, startsNavigation } from "./navigation-progress";

// Like Next, the search params object only changes identity when the URL does.
const route = vi.hoisted(() => ({ pathname: "/app/documents", search: new URLSearchParams() }));
vi.mock("next/navigation", () => ({
  usePathname: () => route.pathname,
  useSearchParams: () => route.search,
}));

const current = new URL("https://documax.online/app/documents");

function anchor(href: string, attrs: Record<string, string> = {}) {
  const a = document.createElement("a");
  a.setAttribute("href", href);
  for (const [k, v] of Object.entries(attrs)) a.setAttribute(k, v);
  return a;
}

const click = (init: MouseEventInit = {}) => new MouseEvent("click", { button: 0, ...init });

describe("startsNavigation", () => {
  it("is true for a plain click on an in-app link to another page or query", () => {
    expect(startsNavigation(click(), anchor("/app/review"), current)).toBe(true);
    expect(startsNavigation(click(), anchor("/app/documents?status=failed"), current)).toBe(true);
  });

  it("is false for the same page, hashes, mail and phone links", () => {
    expect(startsNavigation(click(), anchor("/app/documents"), current)).toBe(false);
    expect(startsNavigation(click(), anchor("#top"), current)).toBe(false);
    expect(startsNavigation(click(), anchor("mailto:help@example.com"), current)).toBe(false);
    expect(startsNavigation(click(), anchor("tel:+100"), current)).toBe(false);
  });

  it("is false for new tabs, downloads, other sites and API routes", () => {
    expect(startsNavigation(click({ metaKey: true }), anchor("/app/review"), current)).toBe(false);
    expect(startsNavigation(click({ ctrlKey: true }), anchor("/app/review"), current)).toBe(false);
    expect(startsNavigation(click({ button: 1 }), anchor("/app/review"), current)).toBe(false);
    expect(startsNavigation(click(), anchor("/app/review", { target: "_blank" }), current)).toBe(false);
    expect(startsNavigation(click(), anchor("/app/report.pdf", { download: "" }), current)).toBe(false);
    expect(startsNavigation(click(), anchor("https://example.com/app/review"), current)).toBe(false);
    expect(startsNavigation(click(), anchor("/api/reports/1/download"), current)).toBe(false);
  });
});

describe("NavigationProgress", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    window.history.replaceState(null, "", "/app/documents");
    route.pathname = "/app/documents";
    route.search = new URLSearchParams();
  });
  afterEach(() => {
    vi.useRealTimers();
    document.body.querySelectorAll("a[data-test]").forEach((a) => a.remove());
  });

  function clickLink(href: string, init: MouseEventInit = {}) {
    const a = anchor(href, { "data-test": "" });
    // Keep jsdom from attempting a real navigation.
    a.addEventListener("click", (e) => e.preventDefault(), { once: true, capture: false });
    document.body.append(a);
    act(() => {
      a.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, button: 0, ...init }));
    });
  }

  it("is idle until an in-app link is clicked, then completes when the route changes", () => {
    const { container, rerender } = render(<NavigationProgress />);
    const bar = container.firstElementChild!;
    expect(bar).toHaveAttribute("data-phase", "idle");
    expect(bar).toHaveAttribute("aria-hidden");

    // Dispatch on document with the link as target: jsdom would otherwise try to navigate.
    const a = anchor("/app/review", { "data-test": "" });
    document.body.append(a);
    act(() => {
      document.dispatchEvent(new MouseEvent("click", { bubbles: true, button: 0 }));
    });
    expect(bar).toHaveAttribute("data-phase", "idle"); // a click on nothing does nothing

    act(() => {
      const event = new MouseEvent("click", { bubbles: true, button: 0 });
      Object.defineProperty(event, "target", { value: a });
      document.dispatchEvent(event);
    });
    expect(bar).toHaveAttribute("data-phase", "loading");

    route.pathname = "/app/review";
    rerender(<NavigationProgress />);
    expect(bar).toHaveAttribute("data-phase", "done");

    act(() => vi.advanceTimersByTime(400));
    expect(bar).toHaveAttribute("data-phase", "idle");
  });

  it("ignores links whose click was cancelled (e.g. handled by the page)", () => {
    const { container } = render(<NavigationProgress />);
    clickLink("/app/review");
    expect(container.firstElementChild).toHaveAttribute("data-phase", "idle");
  });

  it("gives up after 15 seconds if the page never changes", () => {
    const { container } = render(<NavigationProgress />);
    const a = anchor("/app/reports", { "data-test": "" });
    document.body.append(a);
    act(() => {
      const event = new MouseEvent("click", { bubbles: true, button: 0 });
      Object.defineProperty(event, "target", { value: a });
      document.dispatchEvent(event);
    });
    expect(container.firstElementChild).toHaveAttribute("data-phase", "loading");
    act(() => vi.advanceTimersByTime(15_000));
    expect(container.firstElementChild).toHaveAttribute("data-phase", "idle");
  });
});

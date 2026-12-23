"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { cn } from "@/lib/utils";

type Phase = "idle" | "loading" | "done";

/** Give up on a navigation that never completes (e.g. a link to a file download) after this long. */
const MAX_LOADING_MS = 15_000;

/** True when clicking this link starts an in-app navigation to a different page (not a new tab, hash or file). */
export function startsNavigation(event: MouseEvent, anchor: HTMLAnchorElement, current: URL): boolean {
  if (event.defaultPrevented || event.button !== 0) return false;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return false;
  if (anchor.target && anchor.target !== "_self") return false;
  if (anchor.hasAttribute("download")) return false;
  const href = anchor.getAttribute("href");
  if (!href || href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("tel:")) return false;
  const url = new URL(href, current);
  if (url.origin !== current.origin) return false;
  if (url.pathname.startsWith("/api/")) return false;
  return url.pathname !== current.pathname || url.search !== current.search;
}

/**
 * A thin brand-yellow bar at the very top while a page is loading: starts on an in-app link click, creeps forward
 * while the server works, and completes when the new route renders. Decorative (aria-hidden): route `loading.tsx`
 * files announce the wait to assistive tech.
 */
export function NavigationProgress() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [phase, setPhase] = useState<Phase>("idle");
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  const clear = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const anchor = (event.target as Element | null)?.closest?.("a");
      if (!anchor || !startsNavigation(event, anchor, new URL(window.location.href))) return;
      clear();
      setPhase("loading");
      timers.current.push(setTimeout(() => setPhase("idle"), MAX_LOADING_MS));
    };
    // Bubble phase, so links that cancel navigation (preventDefault) are skipped via defaultPrevented.
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  // A new route rendered: finish the bar, then fade it out.
  useEffect(() => {
    setPhase((p) => (p === "loading" ? "done" : p));
  }, [pathname, searchParams]);

  useEffect(() => {
    if (phase !== "done") return;
    clear();
    timers.current.push(setTimeout(() => setPhase("idle"), 400));
    return clear;
  }, [phase]);

  return (
    <div
      aria-hidden
      data-phase={phase}
      className={cn(
        "pointer-events-none fixed inset-x-0 top-0 z-[60] h-[3px] transition-opacity duration-300",
        phase === "idle" ? "opacity-0" : "opacity-100",
      )}
    >
      <div
        className={cn(
          "h-full origin-left bg-yellow shadow-[0_0_8px_var(--color-yellow)]",
          phase === "loading" && "animate-progress-creep",
          phase === "done" && "scale-x-100 transition-transform duration-200",
          phase === "idle" && "scale-x-0",
        )}
      />
    </div>
  );
}

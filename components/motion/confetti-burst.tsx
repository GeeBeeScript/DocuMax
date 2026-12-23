"use client";

import { useEffect, useState } from "react";
import { m, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";

/** Brand-token colours only (no raw hex): yellow, ink, paper and the sticky-note tints. */
const COLORS = ["bg-yellow", "bg-paper", "bg-note-pink", "bg-note-blue", "bg-note-green", "bg-yellow-hover"];

interface Piece {
  left: number;
  drift: number;
  fall: number;
  rotate: number;
  delay: number;
  duration: number;
  size: number;
  round: boolean;
  color: string;
}

/** Deterministic pseudo-random pieces (no Math.random: same layout every render, easy to test). */
function pieces(count: number): Piece[] {
  const rand = (i: number, salt: number) => {
    const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
    return x - Math.floor(x);
  };
  return Array.from({ length: count }, (_, i) => ({
    left: rand(i, 1) * 100,
    drift: (rand(i, 2) - 0.5) * 160,
    fall: 220 + rand(i, 3) * 260,
    rotate: (rand(i, 4) - 0.5) * 720,
    delay: rand(i, 5) * 0.35,
    duration: 1.6 + rand(i, 6) * 1.2,
    size: 8 + Math.round(rand(i, 7) * 7),
    round: rand(i, 8) > 0.6,
    color: COLORS[i % COLORS.length]!,
  }));
}

/**
 * A one-off confetti burst over its (relatively positioned) parent: pieces pop up from the top edge, then fall and
 * fade. Decorative only (aria-hidden, no pointer events). Renders nothing for users who prefer reduced motion, and
 * only after mount so server and client markup match.
 */
export function ConfettiBurst({ count = 64, className }: { count?: number; className?: string }) {
  const reduce = useReducedMotion();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted || reduce) return null;

  return (
    <div aria-hidden className={cn("pointer-events-none absolute inset-0 overflow-hidden", className)}>
      {pieces(count).map((p, i) => (
        <m.span
          key={i}
          data-slot="confetti-piece"
          className={cn("absolute top-0 block", p.color, p.round ? "rounded-full" : "rounded-[2px]")}
          style={{ left: `${p.left}%`, width: p.size, height: p.round ? p.size : p.size * 0.45 }}
          initial={{ y: -16, x: 0, rotate: 0, opacity: 1 }}
          animate={{
            y: [-16, -40, p.fall],
            x: [0, p.drift * 0.3, p.drift],
            rotate: p.rotate,
            opacity: [1, 1, 0],
          }}
          transition={{ duration: p.duration, delay: p.delay, ease: "easeOut", times: [0, 0.2, 1] }}
        />
      ))}
    </div>
  );
}

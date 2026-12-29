"use client";

import { useEffect, useRef } from "react";
import gsap from "gsap";

interface WordRevealTextProps {
  text: string;
  className?: string;
  /** Unique key to re-run reveal when content changes */
  revealKey?: string;
  stagger?: number;
}

/**
 * GSAP staggered word-by-word reveal respecting prefers-reduced-motion.
 */
export function WordRevealText({
  text,
  className = "",
  revealKey,
  stagger = 0.018,
}: WordRevealTextProps) {
  const containerRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !text) return;

    const words = el.querySelectorAll<HTMLSpanElement>("[data-word]");
    if (words.length === 0) return;

    const mm = gsap.matchMedia();
    mm.add(
      {
        motionOk: "(prefers-reduced-motion: no-preference)",
        reduced: "(prefers-reduced-motion: reduce)",
      },
      (context) => {
        const { reduced } = context.conditions ?? {};
        if (reduced) {
          gsap.set(words, { opacity: 1, y: 0 });
          return;
        }
        gsap.fromTo(
          words,
          { opacity: 0.15, y: 3 },
          {
            opacity: 1,
            y: 0,
            duration: 0.24,
            stagger,
            ease: "power2.out",
            clearProps: "transform",
          }
        );
      }
    );

    return () => mm.revert();
  }, [text, revealKey, stagger]);

  const tokens = text.split(/(\s+)/);

  return (
    <p ref={containerRef} className={className}>
      {tokens.map((token, idx) =>
        /^\s+$/.test(token) ? (
          <span key={idx}>{token}</span>
        ) : (
          <span
            key={idx}
            data-word
            className="inline-block will-change-transform"
          >
            {token}
          </span>
        )
      )}
    </p>
  );
}

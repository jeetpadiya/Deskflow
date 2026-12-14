"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

interface ScrollRevealProps {
  children: React.ReactNode;
  className?: string;
}

export function ScrollReveal({ children, className }: ScrollRevealProps) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [visible, setVisible] = React.useState(false);

  React.useEffect(() => {
    const node = ref.current;
    if (!node) return;

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    if (reducedMotion) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true);
            observer.disconnect();
            break;
          }
        }
      },
      { threshold: 0.12 },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      className={cn(
        "transition-[transform,opacity] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-opacity motion-reduce:translate-y-0",
        visible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-8",
        className,
      )}
    >
      {children}
    </div>
  );
}

interface TaglineWordProps {
  word: string;
  scrollContainerRef?: React.RefObject<HTMLDivElement | null>;
}

function TaglineWord({ word }: TaglineWordProps) {
  const wordRef = React.useRef<HTMLSpanElement>(null);
  const [active, setActive] = React.useState(false);

  React.useEffect(() => {
    const el = wordRef.current;
    if (!el) return;

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    if (reducedMotion) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActive(true);
            observer.disconnect();
            break;
          }
        }
      },
      {
        rootMargin: "-15% 0px -30% 0px",
        threshold: 0.5,
      },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <span
      ref={wordRef}
      className={cn(
        "inline-block transition-opacity duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none motion-reduce:opacity-100",
        active ? "opacity-100 text-white" : "opacity-30 text-white",
      )}
    >
      {word}
    </span>
  );
}

interface TaglineRevealProps {
  lines: string[];
}

export function TaglineReveal({ lines }: TaglineRevealProps) {
  return (
    <section
      aria-label="Core promise"
      className="mx-auto w-full max-w-[1120px] px-4 py-24"
    >
      <div className="mx-auto max-w-[680px]">
        <h2 className="heading-2 text-balance">
          {lines.map((line, lineIndex) => {
            const words = line.split(" ");
            return (
              <span key={lineIndex} className="block">
                {words.map((word, wordIndex) => (
                  <React.Fragment key={`${lineIndex}-${wordIndex}`}>
                    <TaglineWord word={word} />
                    {wordIndex < words.length - 1 ? " " : ""}
                  </React.Fragment>
                ))}
              </span>
            );
          })}
        </h2>
      </div>
    </section>
  );
}

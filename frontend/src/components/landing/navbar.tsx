"use client";

import * as React from "react";
import Link from "next/link";
import { CalendarCheck } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { id: "benefits", label: "Benefits" },
  { id: "how-it-works", label: "How it works" },
  { id: "proof", label: "Proof" },
  { id: "faq", label: "FAQ" },
] as const;

interface NavbarProps {
  onStartTrial: () => void;
  signedIn?: boolean;
}

export function Navbar({ onStartTrial, signedIn = false }: NavbarProps) {
  const [menuOpen, setMenuOpen] = React.useState(false);
  const [activeId, setActiveId] = React.useState<string>("benefits");

  React.useEffect(() => {
    const sections = NAV_ITEMS.map((item) => document.getElementById(item.id)).filter(
      (el): el is HTMLElement => el !== null,
    );
    if (sections.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActiveId(entry.target.id);
          }
        }
      },
      { rootMargin: "-40% 0px -50% 0px" },
    );

    for (const section of sections) {
      observer.observe(section);
    }

    return () => observer.disconnect();
  }, []);

  React.useEffect(() => {
    if (!menuOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [menuOpen]);

  return (
    <>
      <header className="fixed top-4 left-0 right-0 z-40 flex justify-center px-4 pointer-events-none">
        <nav
          aria-label="Primary navigation"
          className="pointer-events-auto flex items-center gap-6 rounded-2xl border border-[#313131] bg-[#181818]/80 px-4 py-2 backdrop-blur-md"
        >
          <Link
            href="/"
            className="flex items-center gap-2 rounded-lg px-2 py-1 text-white transition-opacity duration-300 hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
          >
            <CalendarCheck size={20} weight="bold" />
            <span className="title-4 text-white">Deskflow</span>
          </Link>

          <ul className="hidden md:flex items-center gap-2">
            {NAV_ITEMS.map((item) => {
              const isActive = activeId === item.id;
              return (
                <li key={item.id}>
                  <a
                    href={`#${item.id}`}
                    aria-current={isActive ? "page" : undefined}
                    className={cn(
                      "title-4 rounded-lg px-3 py-2 transition-[color,background-color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70",
                      isActive
                        ? "bg-[#272727] text-white"
                        : "text-[#9B9B9B] hover:text-white hover:bg-[#1F1F1F]",
                    )}
                  >
                    {item.label}
                  </a>
                </li>
              );
            })}
          </ul>

          <div className="hidden md:block">
            {signedIn ? (
              <Button asChild size="sm">
                <Link href="/dashboard">Dashboard</Link>
              </Button>
            ) : (
              <Button size="sm" onClick={onStartTrial}>
                Start free trial
              </Button>
            )}
          </div>

          <button
            type="button"
            aria-expanded={menuOpen}
            aria-controls="mobile-menu-panel"
            aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
            onClick={() => setMenuOpen((prev) => !prev)}
            className="md:hidden relative flex h-8 w-8 items-center justify-center rounded-lg border border-[#313131] bg-[#1F1F1F] text-white transition-colors duration-300 hover:bg-[#272727] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 cursor-pointer"
          >
            <span
              className={cn(
                "absolute h-0.5 w-4 bg-white transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]",
                menuOpen ? "translate-y-0 rotate-45" : "-translate-y-1.5 rotate-0",
              )}
            />
            <span
              className={cn(
                "absolute h-0.5 w-4 bg-white transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]",
                menuOpen ? "translate-y-0 -rotate-45" : "translate-y-1.5 rotate-0",
              )}
            />
          </button>
        </nav>
      </header>

      {/* Full height mobile menu panel */}
      <div
        id="mobile-menu-panel"
        aria-hidden={!menuOpen}
        className={cn(
          "fixed inset-0 z-30 flex flex-col justify-between bg-[#000000]/95 px-6 pt-24 pb-10 backdrop-blur-xl transition-[opacity,transform] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] md:hidden",
          menuOpen
            ? "pointer-events-auto opacity-100 translate-y-0"
            : "pointer-events-none opacity-0 -translate-y-4",
        )}
      >
        <ul className="flex flex-col gap-4">
          {NAV_ITEMS.map((item, index) => {
            const delayMs = Math.min(index * 60, 400);
            return (
              <li
                key={item.id}
                style={{ transitionDelay: menuOpen ? `${delayMs}ms` : "0ms" }}
                className={cn(
                  "transition-[transform,opacity] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-opacity motion-reduce:translate-y-0",
                  menuOpen
                    ? "opacity-100 translate-y-0"
                    : "opacity-0 translate-y-6",
                )}
              >
                <a
                  href={`#${item.id}`}
                  onClick={() => setMenuOpen(false)}
                  className={cn(
                    "heading-4 block rounded-xl px-4 py-3 transition-colors duration-300",
                    activeId === item.id
                      ? "bg-[#1F1F1F] text-white"
                      : "text-[#9B9B9B] hover:text-white",
                  )}
                >
                  {item.label}
                </a>
              </li>
            );
          })}
        </ul>

        {signedIn ? (
          <Button asChild size="md" className="w-full">
            <Link href="/dashboard" onClick={() => setMenuOpen(false)}>
              Dashboard
            </Link>
          </Button>
        ) : (
          <Button
            size="md"
            className="w-full"
            onClick={() => {
              setMenuOpen(false);
              onStartTrial();
            }}
          >
            Start free trial
          </Button>
        )}
      </div>
    </>
  );
}

"use client";

import React, { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

export function ThemeToggle() {
  const [renderedDark, setRenderedDark] = useState(false);

  useEffect(() => {
    const sync = () => {
      const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
      const content = meta?.content || "light dark";
      if (content === "dark") setRenderedDark(true);
      else if (content === "light") setRenderedDark(false);
      else setRenderedDark(window.matchMedia("(prefers-color-scheme: dark)").matches);
    };
    sync();
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    mq.addEventListener("change", sync);
    window.addEventListener("storage", sync);
    return () => {
      mq.removeEventListener("change", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const toggle = () => {
    const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
    if (!meta) return;
    const systemDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    const target = renderedDark ? "light" : "dark";
    const systemMatchesTarget = (target === "dark") === systemDark;

    if (systemMatchesTarget) {
      try {
        localStorage.removeItem("color-scheme");
      } catch {}
      meta.content = "light dark";
    } else {
      try {
        localStorage.setItem("color-scheme", target);
      } catch {}
      meta.content = target;
    }
    setRenderedDark(target === "dark");
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={renderedDark ? "Switch to light mode" : "Switch to dark mode"}
      title={renderedDark ? "Switch to light mode" : "Switch to dark mode"}
      className="inline-flex items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-muted)] transition-colors"
    >
      {renderedDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </button>
  );
}

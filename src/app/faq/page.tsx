"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Search, HelpCircle, ChevronDown, ArrowRight } from "lucide-react";
import { PublicHeader } from "@/components/layout/public-header";

interface FaqItem {
  id: string;
  question: string;
  answer: string;
  category: { id: string; name: string; slug: string } | null;
}

export default function FaqPage() {
  const [faqs, setFaqs] = useState<FaqItem[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/faqs")
      .then((r) => r.json())
      .then((d) => setFaqs(d.faqs || []))
      .finally(() => setLoading(false));
  }, []);

  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = q
      ? faqs.filter(
          (f) =>
            f.question.toLowerCase().includes(q) ||
            f.answer.toLowerCase().includes(q) ||
            (f.category?.name || "").toLowerCase().includes(q)
        )
      : faqs;

    const map = new Map<string, FaqItem[]>();
    for (const f of filtered) {
      const groupName = f.category?.name || "General";
      const arr = map.get(groupName) || [];
      arr.push(f);
      map.set(groupName, arr);
    }
    return Array.from(map.entries());
  }, [faqs, query]);

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-page)]">
      <PublicHeader />

      <main className="flex-1 mx-auto w-full max-w-4xl px-4 py-12 sm:px-6 space-y-8">
        <div className="text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-100 text-teal-700 dark:bg-teal-950 dark:text-teal-300">
            <HelpCircle className="h-6 w-6" />
          </div>
          <h1 className="text-3xl font-bold text-[var(--text-primary)]">
            Frequently Asked Questions
          </h1>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">
            Quick answers to common questions about HealthHack 2027 support, registration, and
            reviews.
          </p>

          <search className="mx-auto mt-6 max-w-md relative block">
            <Search className="h-4 w-4 text-[var(--text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              aria-label="Search FAQs"
              placeholder="Search questions..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] pl-10 pr-4 py-3 text-sm text-[var(--text-primary)]"
            />
          </search>
        </div>

        {loading ? (
          <div className="space-y-4 animate-pulse">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-20 rounded-xl bg-[var(--bg-muted)]" />
            ))}
          </div>
        ) : grouped.length === 0 ? (
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-10 text-center text-sm text-[var(--text-secondary)]">
            No FAQs matched your search.
          </div>
        ) : (
          <div className="space-y-8">
            {grouped.map(([categoryName, items]) => (
              <section key={categoryName} className="space-y-3">
                <h2 className="text-sm font-bold uppercase tracking-wider text-teal-700 dark:text-teal-400">
                  {categoryName}
                </h2>
                <div className="space-y-2.5">
                  {items.map((item) => (
                    <details
                      key={item.id}
                      className="group rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 open:shadow-xs"
                    >
                      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold text-sm text-[var(--text-primary)]">
                        <span>{item.question}</span>
                        <ChevronDown className="h-4 w-4 shrink-0 text-[var(--text-secondary)] transition-transform group-open:rotate-180" />
                      </summary>
                      <p className="mt-3 pt-3 border-t border-[var(--border-subtle)] text-sm text-[var(--text-secondary)] leading-relaxed whitespace-pre-wrap">
                        {item.answer}
                      </p>
                    </details>
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div>
            <h3 className="font-bold text-[var(--text-primary)]">Still need help?</h3>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Raise a ticket in the Support Centre and our organising team will respond.
            </p>
          </div>
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-xl bg-teal-600 hover:bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white shrink-0"
          >
            <span>Go to Support Centre</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </main>
    </div>
  );
}

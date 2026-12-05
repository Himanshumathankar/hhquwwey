"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, KeyRound, ArrowRight } from "lucide-react";
import { PublicHeader } from "@/components/layout/public-header";
import { useToast } from "@/components/ui/toast";

export default function RestoreAccessPage() {
  const router = useRouter();
  const { toast } = useToast();

  const [identifier, setIdentifier] = useState("");
  const [teamName, setTeamName] = useState("");
  const [recoveryKey, setRecoveryKey] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier.trim() || !recoveryKey.trim()) {
      setError("Please enter your Team ID or email address and your Recovery Key.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/participant/access/restore", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier: identifier.trim(),
          teamName: teamName.trim() || undefined,
          recoveryKey: recoveryKey.trim().toUpperCase(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not restore access.");
        return;
      }
      toast({
        title: "Session restored",
        description: "Your support ticket history is now accessible on this device.",
        type: "success",
      });
      router.push("/dashboard");
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-page)]">
      <PublicHeader />
      <main className="flex-1 mx-auto w-full max-w-lg px-4 py-12">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] mb-6"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Support Centre
        </Link>

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 sm:p-8 shadow-sm">
          <div className="flex items-center gap-3 mb-5">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-600 text-white">
              <KeyRound className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-[var(--text-primary)]">
                Restore Ticket History
              </h1>
              <p className="text-xs text-[var(--text-secondary)]">
                Use your saved Recovery Key to access your tickets on this device
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div>
              <label
                htmlFor="identifier"
                className="block text-sm font-medium text-[var(--text-primary)] mb-1.5"
              >
                Team ID or Email Address <span className="text-rose-500">*</span>
              </label>
              <input
                id="identifier"
                name="identifier"
                type="text"
                required
                placeholder="HH-VITB-JHU-2027-00340 or you@example.com"
                value={identifier}
                onChange={(e) => {
                  setIdentifier(e.target.value);
                  if (error) setError(null);
                }}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-4 py-3 text-base text-[var(--text-primary)] min-h-12"
              />
            </div>

            <div>
              <label
                htmlFor="teamName"
                className="block text-sm font-medium text-[var(--text-primary)] mb-1.5"
              >
                Team Name (if you accessed without Team ID)
              </label>
              <input
                id="teamName"
                name="teamName"
                type="text"
                placeholder="Optional if using Team ID"
                value={teamName}
                onChange={(e) => setTeamName(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-4 py-3 text-base text-[var(--text-primary)] min-h-12"
              />
            </div>

            <div>
              <label
                htmlFor="recoveryKey"
                className="block text-sm font-medium text-[var(--text-primary)] mb-1.5"
              >
                Recovery Key <span className="text-rose-500">*</span>
              </label>
              <input
                id="recoveryKey"
                name="recoveryKey"
                type="text"
                required
                placeholder="HH27-REC-XXXX-XXXX-XXXX"
                value={recoveryKey}
                onChange={(e) => {
                  setRecoveryKey(e.target.value);
                  if (error) setError(null);
                }}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-4 py-3 text-base font-mono text-[var(--text-primary)] min-h-12"
              />
            </div>

            {error && (
              <p
                role="alert"
                className="rounded-lg bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:bg-rose-950/50 dark:text-rose-300"
              >
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0f294a] hover:bg-[#163a66] dark:bg-teal-600 dark:hover:bg-teal-500 disabled:opacity-60 px-5 py-3 text-sm font-semibold text-white transition-colors min-h-12"
            >
              <span>{submitting ? "Restoring..." : "Restore Access"}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}

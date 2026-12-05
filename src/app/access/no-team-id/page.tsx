"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, UserPlus, ArrowRight, KeyRound } from "lucide-react";
import { PublicHeader } from "@/components/layout/public-header";
import { RecoveryKeyReveal } from "@/components/participant/recovery-key-modal";
import { useToast } from "@/components/ui/toast";

export default function AccessWithoutTeamIdPage() {
  const router = useRouter();
  const { toast } = useToast();

  const [email, setEmail] = useState("");
  const [teamName, setTeamName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [recoveryKey, setRecoveryKey] = useState<string | null>(null);
  const [needsRestore, setNeedsRestore] = useState(false);
  const [restoreKeyInput, setRestoreKeyInput] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const emailTrimmed = email.trim();
    const teamTrimmed = teamName.trim();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailTrimmed)) {
      setError("Please enter a valid email address.");
      return;
    }
    if (teamTrimmed.length < 2) {
      setError("Please enter your registered or proposed team name.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/participant/access/no-team-id", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: emailTrimmed, teamName: teamTrimmed }),
      });
      const data = await res.json();

      if (res.status === 409 && data.requiresRecoveryKey) {
        setNeedsRestore(true);
        setError(data.error);
        return;
      }

      if (!res.ok) {
        setError(data.error || "Unable to access support portal.");
        return;
      }

      if (data.recoveryKey) {
        setRecoveryKey(data.recoveryKey);
        toast({
          title: "Support profile created",
          description: "Save your Recovery Key before continuing.",
          type: "success",
        });
      } else {
        router.push("/dashboard");
      }
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleRestore = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/participant/access/restore", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier: email.trim().toLowerCase(),
          teamName: teamName.trim(),
          recoveryKey: restoreKeyInput.trim().toUpperCase(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Invalid Recovery Key.");
        return;
      }
      toast({ title: "Access restored", type: "success" });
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

        {recoveryKey ? (
          <RecoveryKeyReveal
            recoveryKey={recoveryKey}
            onContinue={() => router.push("/dashboard")}
          />
        ) : (
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 sm:p-8 shadow-sm">
            <div className="flex items-center gap-3 mb-5">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-600 text-white">
                <UserPlus className="h-6 w-6" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-[var(--text-primary)]">
                  Access Without Team ID
                </h1>
                <p className="text-xs text-[var(--text-secondary)]">
                  For registration, team formation, and general queries
                </p>
              </div>
            </div>

            {!needsRestore ? (
              <form onSubmit={handleSubmit} className="space-y-5" noValidate>
                <div>
                  <label
                    htmlFor="email"
                    className="block text-sm font-medium text-[var(--text-primary)] mb-1.5"
                  >
                    Email address <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="email"
                    name="email"
                    type="email"
                    required
                    autoComplete="email"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (error) setError(null);
                    }}
                    aria-describedby="email-help"
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-4 py-3 text-base text-[var(--text-primary)] min-h-12"
                  />
                  <p id="email-help" className="mt-1.5 text-xs text-[var(--text-secondary)] leading-relaxed">
                    Enter the email address you used to fill out the HealthHack registration Google
                    Form or the email address you intend to use for registration.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="teamName"
                    className="block text-sm font-medium text-[var(--text-primary)] mb-1.5"
                  >
                    Team name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="teamName"
                    name="teamName"
                    type="text"
                    required
                    placeholder="e.g. BioSync Labs"
                    value={teamName}
                    onChange={(e) => {
                      setTeamName(e.target.value);
                      if (error) setError(null);
                    }}
                    aria-describedby="teamname-help"
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-4 py-3 text-base text-[var(--text-primary)] min-h-12"
                  />
                  <p id="teamname-help" className="mt-1.5 text-xs text-[var(--text-secondary)]">
                    Enter your registered or proposed team name.
                  </p>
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
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-60 px-5 py-3 text-sm font-semibold text-white transition-colors min-h-12"
                >
                  <span>{submitting ? "Accessing Portal..." : "Access Support Portal"}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            ) : (
              <form onSubmit={handleRestore} className="space-y-5" noValidate>
                <div className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                  <p className="font-semibold flex items-center gap-2">
                    <KeyRound className="h-4 w-4" />
                    Existing Support Profile Found
                  </p>
                  <p className="mt-1 text-xs leading-relaxed">
                    Enter the Recovery Key you received when you first accessed the portal with{" "}
                    <strong>{email}</strong>.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="restoreKey"
                    className="block text-sm font-medium text-[var(--text-primary)] mb-1.5"
                  >
                    Recovery Key <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="restoreKey"
                    name="restoreKey"
                    type="text"
                    required
                    placeholder="HH27-REC-XXXX-XXXX-XXXX"
                    value={restoreKeyInput}
                    onChange={(e) => {
                      setRestoreKeyInput(e.target.value);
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

                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setNeedsRestore(false);
                      setError(null);
                    }}
                    className="px-4 py-3 rounded-xl border border-[var(--border-subtle)] text-sm font-medium hover:bg-[var(--bg-muted)] min-h-12"
                  >
                    Back
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-60 px-5 py-3 text-sm font-semibold text-white min-h-12"
                  >
                    <span>{submitting ? "Verifying..." : "Restore & Continue"}</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

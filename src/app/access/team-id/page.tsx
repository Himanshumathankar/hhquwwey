"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  BadgeCheck,
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
  CheckCircle2,
  Circle,
  Ban,
} from "lucide-react";
import { PublicHeader } from "@/components/layout/public-header";
import { RecoveryKeyReveal } from "@/components/participant/recovery-key-modal";
import { useToast } from "@/components/ui/toast";

type FlowStep =
  | "enter-team-id"
  | "create-password"
  | "login-password"
  | "change-temp-password"
  | "forgot-password";

const SPECIAL_CHAR_RE = /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?`~]/;

export default function AccessWithTeamIdPage() {
  const router = useRouter();
  const { toast } = useToast();

  const [step, setStep] = useState<FlowStep>("enter-team-id");
  const [teamIdCode, setTeamIdCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [temporaryPassword, setTemporaryPassword] = useState("");
  const [recoveryKeyInput, setRecoveryKeyInput] = useState("");

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [createdRecoveryKey, setCreatedRecoveryKey] = useState<string | null>(null);
  const [suspendedOpen, setSuspendedOpen] = useState(false);
  const suspendedDialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = suspendedDialogRef.current;
    if (!dialog) return;
    if (suspendedOpen && !dialog.open) dialog.showModal();
    else if (!suspendedOpen && dialog.open) dialog.close();
  }, [suspendedOpen]);

  const cleanTeamId = (raw: string) =>
    raw
      .trim()
      .replace(/^[\s.,;:!?"'()]+|[\s.,;:!?"'()]+$/g, "")
      .toUpperCase();

  const hasMinLen = password.length > 8;
  const hasUpper = /[A-Z]/.test(password);
  const hasLower = /[a-z]/.test(password);
  const hasNumber = /[0-9]/.test(password);
  const hasSpecial = SPECIAL_CHAR_RE.test(password);
  const isStrongPassword = hasMinLen && hasUpper && hasLower && hasNumber && hasSpecial;
  const passwordsMatch = password.length > 0 && password === confirmPassword;

  const handleCheckTeamId = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = cleanTeamId(teamIdCode);
    setTeamIdCode(trimmed);
    if (trimmed.length < 3) {
      setError("Please enter your Team ID (e.g. HH-VITB-JHU-2027-00340).");
      return;
    }
    if (!/^[A-Z0-9-]+$/.test(trimmed)) {
      setError("Team ID can only contain letters, numbers, and hyphens (no dots or spaces).");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/participant/access/team-id/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ teamIdCode: trimmed }),
      });
      const data = await res.json();
      if (data.suspended) {
        setSuspendedOpen(true);
        return;
      }
      if (!res.ok) {
        setError(data.error || "Unable to verify Team ID.");
        return;
      }

      setTeamIdCode(data.teamIdCode);
      setPassword("");
      setConfirmPassword("");
      if (data.exists && data.hasPassword) {
        setStep("login-password");
      } else {
        setStep("create-password");
      }
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateOrLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (step === "create-password") {
      if (!isStrongPassword) {
        setError(
          "Password must be more than 8 characters and include uppercase, lowercase, number, and special character."
        );
        return;
      }
      if (!passwordsMatch) {
        setError("Password and Confirm Password do not match.");
        return;
      }
    } else if (!password) {
      setError("Please enter your team password.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/participant/access/team-id", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          teamIdCode: teamIdCode.trim().toUpperCase(),
          password,
          ...(step === "create-password" ? { confirmPassword } : {}),
        }),
      });
      const data = await res.json();

      if (data.suspended) {
        setSuspendedOpen(true);
        return;
      }

      if (res.status === 409 && data.requiresRecoveryKey) {
        setStep("forgot-password");
        setError(data.error);
        return;
      }

      if (!res.ok) {
        setError(data.error || "Unable to access support portal.");
        return;
      }

      if (data.requiresPasswordChange) {
        setTemporaryPassword(password);
        setPassword("");
        setConfirmPassword("");
        setStep("change-temp-password");
        toast({
          title: "Temporary password verified",
          description: "Please set a new team password to continue.",
          type: "info",
        });
        return;
      }

      if (data.recoveryKey) {
        setCreatedRecoveryKey(data.recoveryKey);
        toast({
          title: "Team support profile created",
          description: "Save or download your Recovery Key before continuing.",
          type: "success",
        });
      } else {
        toast({ title: "Signed in to team portal", type: "success" });
        router.push("/dashboard");
      }
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCompleteTempReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!isStrongPassword) {
      setError(
        "New password must be more than 8 characters and include uppercase, lowercase, number, and special character."
      );
      return;
    }
    if (!passwordsMatch) {
      setError("New password and Confirm Password do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/participant/access/complete-reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          teamIdCode: teamIdCode.trim().toUpperCase(),
          temporaryPassword,
          newPassword: password,
          confirmPassword,
        }),
      });
      const data = await res.json();
      if (data.suspended) {
        setSuspendedOpen(true);
        return;
      }
      if (!res.ok) {
        setError(data.error || "Unable to update password.");
        return;
      }
      setCreatedRecoveryKey(data.recoveryKey);
      toast({
        title: "Password updated!",
        description: "Save or download your new Recovery Key before continuing.",
        type: "success",
      });
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!teamIdCode.trim() || !recoveryKeyInput.trim()) {
      setError("Please enter your Team ID and Recovery Key.");
      return;
    }
    if (!isStrongPassword) {
      setError(
        "New password must be more than 8 characters and include uppercase, lowercase, number, and special character."
      );
      return;
    }
    if (!passwordsMatch) {
      setError("New password and Confirm Password do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/participant/access/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          teamIdCode: teamIdCode.trim().toUpperCase(),
          recoveryKey: recoveryKeyInput.trim().toUpperCase(),
          newPassword: password,
          confirmPassword,
        }),
      });
      const data = await res.json();
      if (data.suspended) {
        setSuspendedOpen(true);
        return;
      }
      if (!res.ok) {
        setError(data.error || "Unable to reset password.");
        return;
      }
      toast({
        title: "Team password updated",
        description: "You are now signed in.",
        type: "success",
      });
      router.push("/dashboard");
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const PasswordRules = () => (
    <div className="rounded-xl bg-[var(--bg-muted)]/70 p-3 text-xs space-y-1.5">
      <p className="font-semibold text-[var(--text-primary)]">Password requirements:</p>
      {[
        { ok: hasMinLen, label: "More than 8 characters (9+ characters)" },
        { ok: hasUpper, label: "At least one uppercase letter (A-Z)" },
        { ok: hasLower, label: "At least one lowercase letter (a-z)" },
        { ok: hasNumber, label: "At least one number (0-9)" },
        { ok: hasSpecial, label: "At least one special character (e.g. !@#$%^&*)" },
      ].map((rule) => (
        <div key={rule.label} className="flex items-center gap-2">
          {rule.ok ? (
            <CheckCircle2 className="h-3.5 w-3.5 text-teal-600 shrink-0" />
          ) : (
            <Circle className="h-3.5 w-3.5 text-[var(--text-secondary)] shrink-0" />
          )}
          <span
            className={
              rule.ok ? "text-teal-700 dark:text-teal-300" : "text-[var(--text-secondary)]"
            }
          >
            {rule.label}
          </span>
        </div>
      ))}
    </div>
  );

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

        {createdRecoveryKey ? (
          <RecoveryKeyReveal
            recoveryKey={createdRecoveryKey}
            teamIdCode={teamIdCode}
            onContinue={() => router.push("/dashboard")}
          />
        ) : (
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 sm:p-8 shadow-sm">
            <div className="flex items-center gap-3 mb-5">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#0f294a] text-white dark:bg-teal-900/60 dark:text-teal-300">
                {step === "forgot-password" ? (
                  <KeyRound className="h-6 w-6" />
                ) : (
                  <BadgeCheck className="h-6 w-6" />
                )}
              </div>
              <div>
                <h1 className="text-xl font-bold text-[var(--text-primary)]">
                  {step === "forgot-password"
                    ? "Reset Team Password"
                    : step === "change-temp-password"
                      ? "Set New Team Password"
                      : step === "create-password"
                        ? "Set Up Team Password"
                        : step === "login-password"
                          ? "Team Sign In"
                          : "Access with Team ID"}
                </h1>
                <p className="text-xs text-[var(--text-secondary)]">
                  {step === "create-password"
                    ? "Create a shared password so your entire team can check queries"
                    : "HealthHack 2027 Participant Portal"}
                </p>
              </div>
            </div>

            {step === "enter-team-id" && (
              <form onSubmit={handleCheckTeamId} className="space-y-5" noValidate>
                <div>
                  <label
                    htmlFor="teamIdCode"
                    className="block text-sm font-medium text-[var(--text-primary)] mb-1.5"
                  >
                    HealthHack 2027 Team ID <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="teamIdCode"
                    name="teamIdCode"
                    type="text"
                    required
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="characters"
                    spellCheck={false}
                    placeholder="HH-VITB-JHU-2027-00340"
                    value={teamIdCode}
                    onChange={(e) => {
                      setTeamIdCode(e.target.value);
                      if (error) setError(null);
                    }}
                    aria-describedby="teamid-help"
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-4 py-3 text-base font-mono text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 min-h-12"
                  />
                  <p id="teamid-help" className="mt-1.5 text-xs text-[var(--text-secondary)]">
                    Example: <code className="font-mono">HH-VITB-JHU-2027-00340</code>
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
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0f294a] hover:bg-[#163a66] dark:bg-teal-600 dark:hover:bg-teal-500 disabled:opacity-60 px-5 py-3 text-sm font-semibold text-white transition-colors min-h-12"
                >
                  <span>{submitting ? "Checking..." : "Continue"}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>

                <div className="pt-2 text-center">
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setPassword("");
                      setConfirmPassword("");
                      setStep("forgot-password");
                    }}
                    className="text-xs font-medium text-teal-600 dark:text-teal-400 hover:underline"
                  >
                    Forgot Password? Reset using Team ID &amp; Recovery Key
                  </button>
                </div>
              </form>
            )}

            {(step === "create-password" || step === "login-password") && (
              <form onSubmit={handleCreateOrLogin} className="space-y-4" noValidate>
                <div className="flex items-center justify-between rounded-xl bg-[var(--bg-muted)] px-3.5 py-2.5 text-xs">
                  <span>
                    Team ID: <strong className="font-mono">{teamIdCode}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setStep("enter-team-id");
                      setError(null);
                      setPassword("");
                      setConfirmPassword("");
                    }}
                    className="font-semibold text-teal-600 dark:text-teal-400 hover:underline"
                  >
                    Change
                  </button>
                </div>

                <div>
                  <label
                    htmlFor="teamPassword"
                    className="block text-sm font-medium text-[var(--text-primary)] mb-1.5"
                  >
                    {step === "create-password" ? "Create Team Password" : "Team Password"}{" "}
                    <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      id="teamPassword"
                      type={showPassword ? "text" : "password"}
                      required
                      autoComplete={step === "create-password" ? "new-password" : "current-password"}
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (error) setError(null);
                      }}
                      placeholder={
                        step === "create-password"
                          ? "Enter >8 chars with a special character"
                          : "Enter your team password"
                      }
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] pl-4 pr-11 py-3 text-base text-[var(--text-primary)] min-h-12"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      aria-pressed={showPassword}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {step === "create-password" && (
                  <>
                    <div>
                      <label
                        htmlFor="confirmTeamPassword"
                        className="block text-sm font-medium text-[var(--text-primary)] mb-1.5"
                      >
                        Confirm Team Password <span className="text-rose-500">*</span>
                      </label>
                      <div className="relative">
                        <input
                          id="confirmTeamPassword"
                          type={showConfirmPassword ? "text" : "password"}
                          required
                          autoComplete="new-password"
                          value={confirmPassword}
                          onChange={(e) => {
                            setConfirmPassword(e.target.value);
                            if (error) setError(null);
                          }}
                          placeholder="Re-enter team password"
                          className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] pl-4 pr-11 py-3 text-base text-[var(--text-primary)] min-h-12"
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirmPassword((v) => !v)}
                          aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"}
                          aria-pressed={showConfirmPassword}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        >
                          {showConfirmPassword ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    </div>
                    <PasswordRules />
                  </>
                )}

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
                  <span>
                    {submitting
                      ? "Accessing Portal..."
                      : step === "create-password"
                        ? "Create Password & Access Portal"
                        : "Access Support Portal"}
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </button>

                {step === "login-password" && (
                  <div className="pt-1 text-center">
                    <button
                      type="button"
                      onClick={() => {
                        setError(null);
                        setPassword("");
                        setConfirmPassword("");
                        setStep("forgot-password");
                      }}
                      className="text-xs font-medium text-teal-600 dark:text-teal-400 hover:underline"
                    >
                      Forgot Password? Reset with Recovery Key
                    </button>
                  </div>
                )}
              </form>
            )}

            {step === "change-temp-password" && (
              <form onSubmit={handleCompleteTempReset} className="space-y-4" noValidate>
                <div className="rounded-xl bg-amber-50 p-3.5 text-xs text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                  You signed in with a temporary password for{" "}
                  <strong className="font-mono">{teamIdCode}</strong>. Please set a new team
                  password now. A new Recovery Key will be generated for your team right after.
                </div>

                <div>
                  <label
                    htmlFor="changeTempNewPassword"
                    className="block text-sm font-medium text-[var(--text-primary)] mb-1.5"
                  >
                    New Team Password <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      id="changeTempNewPassword"
                      type={showPassword ? "text" : "password"}
                      required
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (error) setError(null);
                      }}
                      placeholder="Enter new strong password"
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] pl-4 pr-11 py-3 text-base text-[var(--text-primary)] min-h-12"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      aria-pressed={showPassword}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[var(--text-secondary)]"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="changeTempConfirmPassword"
                    className="block text-sm font-medium text-[var(--text-primary)] mb-1.5"
                  >
                    Confirm New Password <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      id="changeTempConfirmPassword"
                      type={showConfirmPassword ? "text" : "password"}
                      required
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => {
                        setConfirmPassword(e.target.value);
                        if (error) setError(null);
                      }}
                      placeholder="Re-enter new password"
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] pl-4 pr-11 py-3 text-base text-[var(--text-primary)] min-h-12"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((v) => !v)}
                      aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"}
                      aria-pressed={showConfirmPassword}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[var(--text-secondary)]"
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                <PasswordRules />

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
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-60 px-5 py-3 text-sm font-semibold text-white min-h-12"
                >
                  <span>{submitting ? "Updating Password..." : "Save New Password & Get Recovery Key"}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            )}

            {step === "forgot-password" && (
              <form onSubmit={handleForgotPassword} className="space-y-4" noValidate>
                <div>
                  <label
                    htmlFor="forgotTeamId"
                    className="block text-sm font-medium text-[var(--text-primary)] mb-1.5"
                  >
                    HealthHack 2027 Team ID <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="forgotTeamId"
                    type="text"
                    required
                    placeholder="HH-VITB-JHU-2027-00340"
                    value={teamIdCode}
                    onChange={(e) => setTeamIdCode(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-4 py-3 text-base font-mono text-[var(--text-primary)] min-h-12"
                  />
                </div>

                <div>
                  <label
                    htmlFor="forgotRecoveryKey"
                    className="block text-sm font-medium text-[var(--text-primary)] mb-1.5"
                  >
                    Team Recovery Key <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="forgotRecoveryKey"
                    type="text"
                    required
                    placeholder="HH27-REC-XXXX-XXXX-XXXX"
                    value={recoveryKeyInput}
                    onChange={(e) => setRecoveryKeyInput(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-4 py-3 text-base font-mono text-[var(--text-primary)] min-h-12"
                  />
                </div>

                <div>
                  <label
                    htmlFor="newTeamPassword"
                    className="block text-sm font-medium text-[var(--text-primary)] mb-1.5"
                  >
                    New Password <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      id="newTeamPassword"
                      type={showPassword ? "text" : "password"}
                      required
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="More than 8 chars with a special char"
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] pl-4 pr-11 py-3 text-base text-[var(--text-primary)] min-h-12"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      aria-pressed={showPassword}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[var(--text-secondary)]"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="confirmNewTeamPassword"
                    className="block text-sm font-medium text-[var(--text-primary)] mb-1.5"
                  >
                    Confirm New Password <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      id="confirmNewTeamPassword"
                      type={showConfirmPassword ? "text" : "password"}
                      required
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter new password"
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] pl-4 pr-11 py-3 text-base text-[var(--text-primary)] min-h-12"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((v) => !v)}
                      aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"}
                      aria-pressed={showConfirmPassword}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[var(--text-secondary)]"
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                <PasswordRules />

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
                      setStep("enter-team-id");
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
                    <span>{submitting ? "Resetting..." : "Reset Password & Sign In"}</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </main>

      <dialog
        ref={suspendedDialogRef}
        aria-labelledby="suspended-dialog-title"
        onCancel={(e) => {
          e.preventDefault();
          setSuspendedOpen(false);
        }}
        className="m-auto max-w-md w-[calc(100%-2rem)] rounded-2xl border border-rose-300 bg-[var(--bg-surface)] p-6 text-[var(--text-primary)] shadow-2xl dark:border-rose-800"
      >
        <div className="flex items-center gap-3 text-rose-600 dark:text-rose-400">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-rose-100 dark:bg-rose-950 shrink-0">
            <Ban className="h-6 w-6" />
          </div>
          <div>
            <h1 id="suspended-dialog-title" className="text-lg font-bold text-[var(--text-primary)]">
              Team ID Suspended
            </h1>
            <p className="text-xs font-mono text-[var(--text-secondary)]">{teamIdCode}</p>
          </div>
        </div>
        <p className="mt-4 text-sm text-[var(--text-secondary)] leading-relaxed">
          This Team ID is currently suspended. Please contact the HealthHack 2027 coordinators for
          assistance.
        </p>
        <div className="mt-6 flex justify-end">
          <button
            type="button"
            autoFocus
            onClick={() => setSuspendedOpen(false)}
            className="rounded-xl bg-rose-600 hover:bg-rose-700 px-5 py-2.5 text-sm font-semibold text-white"
          >
            Okay
          </button>
        </div>
      </dialog>
    </div>
  );
}

"use client";

import React, { useState } from "react";
import { Copy, Check, Download, KeyRound, ArrowRight, ShieldAlert } from "lucide-react";
import { useToast } from "@/components/ui/toast";

interface RecoveryKeyModalProps {
  recoveryKey: string;
  teamIdCode?: string;
  onContinue: () => void;
}

export function RecoveryKeyReveal({
  recoveryKey,
  teamIdCode,
  onContinue,
}: RecoveryKeyModalProps) {
  const [copied, setCopied] = useState(false);
  const [downloaded, setDownloaded] = useState(false);
  const { toast } = useToast();

  const copyKey = async () => {
    try {
      await navigator.clipboard.writeText(recoveryKey);
      setCopied(true);
      toast({
        title: "Recovery Key copied",
        description: "Store it somewhere safe — it will not be emailed.",
        type: "success",
      });
    } catch {
      toast({
        title: "Copy failed",
        description: "Please select and copy the key manually.",
        type: "error",
      });
    }
  };

  const downloadKey = () => {
    const content = [
      "HealthHack 2027 – Support Portal Recovery Key",
      "==============================================",
      teamIdCode ? `Team ID: ${teamIdCode}` : null,
      `Recovery Key: ${recoveryKey}`,
      "",
      "Keep this file safe. You can use this Recovery Key to reset your",
      "team password or restore ticket access on any device.",
      "Note: Email notifications are not sent.",
    ]
      .filter((line) => line !== null)
      .join("\n");

    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = teamIdCode
      ? `healthhack-2027-recovery-${teamIdCode}.txt`
      : "healthhack-2027-recovery-key.txt";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setDownloaded(true);
    toast({
      title: "Recovery Key downloaded",
      description: "Saved as a .txt file for your team.",
      type: "success",
    });
  };

  return (
    <div className="rounded-2xl border border-teal-300 bg-[var(--bg-surface)] p-6 sm:p-8 shadow-lg dark:border-teal-800">
      <div className="flex items-center gap-3 text-teal-700 dark:text-teal-300">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-100 dark:bg-teal-950">
          <KeyRound className="h-6 w-6" />
        </div>
        <div>
          <h2 className="text-lg font-bold text-[var(--text-primary)]">
            Save Your Team Recovery Key
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Shown once for your team&apos;s security
          </p>
        </div>
      </div>

      <p className="mt-4 text-sm text-[var(--text-secondary)] leading-relaxed">
        HealthHack 2027 does not send emails or OTPs. Share your team password with your teammates,
        and download or copy this Recovery Key in case you ever need to reset your password or
        restore access.
      </p>

      <div className="mt-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-4 py-3.5 space-y-3">
        <code className="block font-mono text-base sm:text-lg font-bold tracking-wider text-[var(--text-primary)] select-all text-center sm:text-left">
          {recoveryKey}
        </code>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={copyKey}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-teal-50 dark:hover:bg-teal-950 transition-colors"
          >
            {copied ? <Check className="h-4 w-4 text-teal-600" /> : <Copy className="h-4 w-4" />}
            <span>{copied ? "Copied" : "Copy Key"}</span>
          </button>

          <button
            type="button"
            onClick={downloadKey}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors"
          >
            {downloaded ? <Check className="h-4 w-4" /> : <Download className="h-4 w-4" />}
            <span>{downloaded ? "Downloaded (.txt)" : "Download Key (.txt)"}</span>
          </button>
        </div>
      </div>

      <div className="mt-4 flex items-start gap-2.5 rounded-xl bg-amber-50 p-3.5 text-xs text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
        <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
        <span>
          Keep this key private within your team. You will need your Team ID and this Recovery Key
          if you ever use Forgot Password.
        </span>
      </div>

      <button
        type="button"
        onClick={onContinue}
        className="mt-6 w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0f294a] hover:bg-[#163a66] dark:bg-teal-600 dark:hover:bg-teal-500 px-5 py-3 text-sm font-semibold text-white transition-colors min-h-12"
      >
        <span>I&apos;ve Saved My Key — Continue to Dashboard</span>
        <ArrowRight className="h-4 w-4" />
      </button>
    </div>
  );
}

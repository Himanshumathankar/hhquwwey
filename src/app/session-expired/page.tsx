import Link from "next/link";
import { Clock, ArrowRight } from "lucide-react";

export default function SessionExpiredPage() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[var(--bg-page)] px-4 text-center">
      <div className="max-w-md w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 shadow-sm">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
          <Clock className="h-6 w-6" />
        </div>
        <h1 className="text-xl font-bold text-[var(--text-primary)]">Session Expired</h1>
        <p className="mt-2 text-sm text-[var(--text-secondary)]">
          Your support session has expired for security. Please sign in again or restore your
          history with your Recovery Key.
        </p>
        <div className="mt-6 flex flex-col sm:flex-row gap-3 justify-center">
          <Link
            href="/access/restore"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-600 hover:bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white"
          >
            <span>Restore with Key</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/"
            className="rounded-xl border border-[var(--border-subtle)] px-5 py-2.5 text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-muted)]"
          >
            Support Centre
          </Link>
        </div>
      </div>
    </div>
  );
}

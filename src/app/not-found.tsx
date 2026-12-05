import Link from "next/link";
import { BrandLogo } from "@/components/ui/brand-logo";
import { ArrowLeft } from "lucide-react";

export default function NotFound() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[var(--bg-page)] px-4 text-center">
      <div className="mb-8">
        <BrandLogo />
      </div>
      <div className="max-w-md w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 shadow-sm">
        <p className="font-mono text-4xl font-bold text-teal-600 dark:text-teal-400">404</p>
        <h1 className="mt-2 text-xl font-bold text-[var(--text-primary)]">Page Not Found</h1>
        <p className="mt-2 text-sm text-[var(--text-secondary)]">
          The page or ticket you are looking for does not exist or has been moved.
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex items-center gap-2 rounded-xl bg-teal-600 hover:bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Return to Support Centre
        </Link>
      </div>
    </div>
  );
}

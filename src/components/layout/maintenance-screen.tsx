import { Wrench, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { BrandLogo } from "@/components/ui/brand-logo";

export function MaintenanceScreen({ eventName = "HealthHack 2027" }: { eventName?: string }) {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[var(--bg-page)] px-4 text-center">
      <div className="mb-8">
        <BrandLogo />
      </div>
      <div className="max-w-md w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 shadow-sm">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
          <Wrench className="h-7 w-7" />
        </div>
        <h1 className="text-2xl font-bold text-[var(--text-primary)]">
          Scheduled Maintenance
        </h1>
        <p className="mt-3 text-sm text-[var(--text-secondary)] leading-relaxed">
          The {eventName} Support Centre is currently undergoing brief maintenance to serve you
          better. Please check back shortly.
        </p>
        <div className="mt-6 pt-5 border-t border-[var(--border-subtle)]">
          <Link
            href="/admin/login"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            Organising Committee Login
          </Link>
        </div>
      </div>
    </div>
  );
}

import Link from "next/link";
import {
  BadgeCheck,
  UserPlus,
  Clock,
  BellOff,
  BookmarkCheck,
  RefreshCw,
  ArrowRight,
  KeyRound,
  HeartPulse,
  Shield,
} from "lucide-react";
import { PublicHeader } from "@/components/layout/public-header";
import { MaintenanceScreen } from "@/components/layout/maintenance-screen";
import { getAppSettings } from "@/lib/settings";
import { ensureSystemBootstrap } from "@/lib/services/bootstrap-service";
import { getParticipantSession } from "@/lib/auth/participant";

export const dynamic = "force-dynamic";

export default async function LandingPage() {
  await ensureSystemBootstrap();
  const [settings, participantSession] = await Promise.all([
    getAppSettings(),
    getParticipantSession(),
  ]);

  if (settings.maintenanceMode) {
    return <MaintenanceScreen eventName={settings.eventName} />;
  }

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-page)]">
      <PublicHeader />

      <main className="flex-1">
        {/* Hero Section */}
        <section className="relative overflow-hidden border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#0f294a] via-teal-500 to-sky-500" />
          <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 sm:py-16 text-center">
            <div className="inline-flex items-center gap-2 rounded-full border border-teal-200 bg-teal-50 px-3.5 py-1 text-xs font-semibold text-teal-800 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-300 mb-5">
              <HeartPulse className="h-3.5 w-3.5" />
              <span>{settings.eventName} Organising Committee Helpdesk</span>
            </div>

            <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-[var(--text-primary)]">
              Welcome to the {settings.eventName} Support Centre
            </h1>

            <p className="mx-auto mt-4 max-w-2xl text-base sm:text-lg text-[var(--text-secondary)] leading-relaxed">
              {settings.welcomeMessage}
            </p>

            {participantSession && (
              <div className="mt-6 inline-flex items-center gap-3 rounded-xl border border-teal-200 bg-teal-50/80 px-4 py-2.5 text-sm dark:border-teal-800 dark:bg-teal-950/40">
                <span className="text-[var(--text-primary)]">
                  Signed in as{" "}
                  <strong>
                    {participantSession.participant.teamIdCode ||
                      participantSession.participant.email}
                  </strong>
                </span>
                <Link
                  href="/dashboard"
                  className="inline-flex items-center gap-1 font-semibold text-teal-700 dark:text-teal-300 hover:underline"
                >
                  Go to Dashboard
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            )}
          </div>
        </section>

        {/* Team ID Question & Selection Cards */}
        <section className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
          <div className="text-center mb-8">
            <h2 className="text-xl sm:text-2xl font-bold text-[var(--text-primary)]">
              Do you have a HealthHack 2027 Team ID?
            </h2>
            <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
              Select the option that best matches your registration status to continue.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Option A */}
            <Link
              href="/access/team-id"
              className="group relative flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-7 shadow-sm transition-all duration-200 hover:-translate-y-1 hover:border-teal-500 hover:shadow-md"
            >
              <div>
                <div className="flex items-center justify-between">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#0f294a] text-white dark:bg-teal-900/60 dark:text-teal-300">
                    <BadgeCheck className="h-6 w-6" />
                  </div>
                  <span className="rounded-full bg-[var(--bg-muted)] px-3 py-1 text-xs font-semibold text-[var(--text-secondary)]">
                    Option A
                  </span>
                </div>
                <h3 className="mt-5 text-xl font-bold text-[var(--text-primary)] group-hover:text-teal-600 dark:group-hover:text-teal-400 transition-colors">
                  Yes, I have a Team ID
                </h3>
                <p className="mt-2 text-sm text-[var(--text-secondary)] leading-relaxed">
                  Access your team&apos;s support tickets, submit new queries, and track responses.
                </p>
              </div>

              <div className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-teal-600 dark:text-teal-400">
                <span>Continue with Team ID</span>
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
              </div>
            </Link>

            {/* Option B */}
            <Link
              href="/access/no-team-id"
              className="group relative flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-7 shadow-sm transition-all duration-200 hover:-translate-y-1 hover:border-teal-500 hover:shadow-md"
            >
              <div>
                <div className="flex items-center justify-between">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-teal-600 text-white dark:bg-sky-900/60 dark:text-sky-300">
                    <UserPlus className="h-6 w-6" />
                  </div>
                  <span className="rounded-full bg-[var(--bg-muted)] px-3 py-1 text-xs font-semibold text-[var(--text-secondary)]">
                    Option B
                  </span>
                </div>
                <h3 className="mt-5 text-xl font-bold text-[var(--text-primary)] group-hover:text-teal-600 dark:group-hover:text-teal-400 transition-colors">
                  No, I don&apos;t have a Team ID
                </h3>
                <p className="mt-2 text-sm text-[var(--text-secondary)] leading-relaxed">
                  Get assistance with registration, team formation, and other general queries.
                </p>
              </div>

              <div className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-teal-600 dark:text-teal-400">
                <span>Continue with Email &amp; Team Name</span>
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
              </div>
            </Link>
          </div>

          <div className="mt-6 text-center">
            <Link
              href="/access/restore"
              className="inline-flex items-center gap-2 text-sm font-medium text-[var(--text-secondary)] hover:text-teal-600 dark:hover:text-teal-400 transition-colors"
            >
              <KeyRound className="h-4 w-4" />
              <span>Returning on a new device? Restore ticket history with your Recovery Key</span>
            </Link>
          </div>
        </section>

        {/* Important Information Section */}
        <section className="mx-auto max-w-5xl px-4 pb-16 sm:px-6">
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 sm:p-8">
            <div className="flex items-center gap-2.5 mb-5">
              <Shield className="h-5 w-5 text-teal-600 dark:text-teal-400" />
              <h2 className="text-lg font-bold text-[var(--text-primary)]">
                Important Information Before You Submit
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="flex items-start gap-3 rounded-xl bg-[var(--bg-muted)] p-4">
                <Clock className="h-5 w-5 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
                <div className="text-sm">
                  <p className="font-semibold text-[var(--text-primary)]">Submit anytime</p>
                  <p className="text-[var(--text-secondary)] mt-0.5">
                    You can submit queries at any time.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 rounded-xl bg-[var(--bg-muted)] p-4">
                <RefreshCw className="h-5 w-5 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
                <div className="text-sm">
                  <p className="font-semibold text-[var(--text-primary)]">
                    Allow {settings.responseWindowHours} hours for review
                  </p>
                  <p className="text-[var(--text-secondary)] mt-0.5">
                    Please allow the support team at least {settings.responseWindowHours} hours to
                    review your request.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 rounded-xl bg-[var(--bg-muted)] p-4">
                <BellOff className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div className="text-sm">
                  <p className="font-semibold text-[var(--text-primary)]">No email notifications</p>
                  <p className="text-[var(--text-secondary)] mt-0.5">
                    Email notifications will not be sent. You must revisit this portal to check
                    responses.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 rounded-xl bg-[var(--bg-muted)] p-4 sm:col-span-2 lg:col-span-3">
                <BookmarkCheck className="h-5 w-5 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
                <div className="text-sm">
                  <p className="font-semibold text-[var(--text-primary)]">
                    Save your Ticket ID and Recovery Key
                  </p>
                  <p className="text-[var(--text-secondary)] mt-0.5">
                    Save your Ticket ID for future reference, and keep your Recovery Key safe so you
                    can restore your ticket history on any device.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] py-6 text-center text-xs text-[var(--text-secondary)]">
        <div className="mx-auto max-w-6xl px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>© 2027 {settings.eventName} Organising Committee. All rights reserved.</span>
          <div className="flex items-center gap-4">
            <Link href="/faq" className="hover:text-[var(--text-primary)]">
              FAQ
            </Link>
            <Link href="/help" className="hover:text-[var(--text-primary)]">
              Help &amp; Instructions
            </Link>
            <Link href="/admin/login" className="hover:text-[var(--text-primary)]">
              Admin Portal
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

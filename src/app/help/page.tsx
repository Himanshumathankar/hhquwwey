import Link from "next/link";
import { PublicHeader } from "@/components/layout/public-header";
import {
  BookOpen,
  BellOff,
  KeyRound,
  BookmarkCheck,
  Clock,
  CheckCircle2,
  ArrowRight,
} from "lucide-react";

export default function HelpPage() {
  const statuses = [
    { name: "Open", desc: "Your ticket has been submitted and is waiting for review by the organising team." },
    { name: "In Progress", desc: "A support team member is actively investigating or working on your query." },
    { name: "Awaiting Participant Response", desc: "The support team needs additional details from you. Open your ticket and reply." },
    { name: "Resolved", desc: "The support team has provided a solution or answer to your query." },
    { name: "Closed", desc: "The ticket has been formally completed." },
    { name: "Reopened", desc: "The ticket was reopened because it required further attention." },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-page)]">
      <PublicHeader />

      <main className="flex-1 mx-auto w-full max-w-4xl px-4 py-12 sm:px-6 space-y-8">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-teal-700 dark:text-teal-400">
            <BookOpen className="h-4 w-4" />
            <span>Participant Guide</span>
          </div>
          <h1 className="mt-2 text-3xl font-bold text-[var(--text-primary)]">
            Help &amp; Portal Instructions
          </h1>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">
            Everything you need to know about raising queries and tracking responses for HealthHack
            2027.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-2">
            <h2 className="font-bold text-[var(--text-primary)] flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-teal-600" />
              How to Create a Ticket
            </h2>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              From the Support Centre home page, select whether you have a HealthHack 2027 Team ID.
              Once inside your dashboard, click <strong>+ Ask a Question</strong>, select the
              appropriate category, fill in your team details and question, and optionally attach up
              to 3 PNG/JPG/PDF files (max 10 MB each).
            </p>
          </section>

          <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-2">
            <h2 className="font-bold text-[var(--text-primary)] flex items-center gap-2">
              <Clock className="h-5 w-5 text-sky-600" />
              How to Check Ticket Status
            </h2>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              Revisit this portal after at least <strong>3 hours</strong>. Your dashboard lists all
              tickets you have submitted, along with a <strong>New Reply</strong> indicator whenever
              the organising team has posted an update.
            </p>
          </section>

          <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-2">
            <h2 className="font-bold text-[var(--text-primary)] flex items-center gap-2">
              <BookmarkCheck className="h-5 w-5 text-teal-600" />
              Save Your Ticket ID
            </h2>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              Every submission receives a unique Ticket ID (e.g.,{" "}
              <code className="font-mono">HH27-SUP-000001</code>). Copy and save it for quick
              search and reference when communicating with the organising committee.
            </p>
          </section>

          <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-2">
            <h2 className="font-bold text-[var(--text-primary)] flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-indigo-600" />
              Restore Ticket Access on Another Device
            </h2>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              When you first access the portal, you receive a personal{" "}
              <strong>Recovery Key</strong>. If you switch browsers or devices, click{" "}
              <Link href="/access/restore" className="text-teal-600 dark:text-teal-400 underline">
                Restore Ticket History
              </Link>{" "}
              and enter your Team ID (or email) + Recovery Key.
            </p>
          </section>
        </div>

        <section className="rounded-2xl border border-amber-300 bg-amber-50 p-6 dark:border-amber-800 dark:bg-amber-950/40">
          <h2 className="font-bold text-amber-950 dark:text-amber-200 flex items-center gap-2">
            <BellOff className="h-5 w-5" />
            Why No Email Notifications Are Sent
          </h2>
          <p className="mt-2 text-sm text-amber-900 dark:text-amber-200/90 leading-relaxed">
            To keep support fast, reliable, and free of email delivery delays or spam filters,
            HealthHack 2027 does not send email, SMS, or WhatsApp notifications. Always check your
            dashboard directly for responses.
          </p>
        </section>

        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
          <h2 className="text-lg font-bold text-[var(--text-primary)] mb-4">
            What Ticket Statuses Mean
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {statuses.map((s) => (
              <div key={s.name} className="rounded-xl bg-[var(--bg-muted)]/60 p-4">
                <p className="font-semibold text-sm text-[var(--text-primary)]">{s.name}</p>
                <p className="mt-1 text-xs text-[var(--text-secondary)] leading-relaxed">{s.desc}</p>
              </div>
            ))}
          </div>
        </section>

        <div className="text-center">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-xl bg-[#0f294a] hover:bg-[#163a66] dark:bg-teal-600 dark:hover:bg-teal-500 px-6 py-3 text-sm font-semibold text-white"
          >
            <span>Return to Support Centre</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </main>
    </div>
  );
}

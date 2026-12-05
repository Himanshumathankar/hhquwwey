"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  Upload,
  X,
  CheckCircle2,
  Copy,
  Check,
  BellOff,
  Clock,
  HelpCircle,
  Send,
  FileText,
} from "lucide-react";
import { ParticipantHeader, ParticipantInfo } from "@/components/participant/participant-header";
import { StatusBadge } from "@/components/ui/badges";
import { useToast } from "@/components/ui/toast";
import { addHours, formatIST } from "@/lib/time";

interface CategoryItem {
  id: string;
  name: string;
  slug: string;
}

interface FaqSuggestion {
  id: string;
  question: string;
  answer: string;
}

interface SubmittedTicketInfo {
  id: string;
  ticketNumber: string;
  subject: string;
  category: { name: string };
  createdAt: string;
  responseWindowHours: number;
}

const DRAFT_KEY = "hh27_ticket_draft";

export default function NewTicketPage() {
  const router = useRouter();
  const { toast } = useToast();

  const [participant, setParticipant] = useState<ParticipantInfo | null>(null);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [faqSuggestions, setFaqSuggestions] = useState<FaqSuggestion[]>([]);

  const [categoryId, setCategoryId] = useState("");
  const [teamLeaderStatus, setTeamLeaderStatus] = useState<"YES" | "NO" | "NOT_APPLICABLE">("YES");
  const [submittedTeamName, setSubmittedTeamName] = useState("");
  const [submittedByName, setSubmittedByName] = useState("");
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [idempotencyKey, setIdempotencyKey] = useState(() =>
    typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}`
  );

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submittedTicket, setSubmittedTicket] = useState<SubmittedTicketInfo | null>(null);
  const [copiedId, setCopiedId] = useState(false);

  // Load participant, categories, and draft
  useEffect(() => {
    Promise.all([
      fetch("/api/participant/me").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/categories").then((r) => (r.ok ? r.json() : { categories: [] })),
    ]).then(([meData, catData]) => {
      if (!meData?.authenticated) {
        router.replace("/");
        return;
      }
      setParticipant(meData.participant);
      setCategories(catData.categories || []);

      if (meData.participant.teamName) {
        setSubmittedTeamName(meData.participant.teamName);
      }
      if (meData.participant.fullName) {
        setSubmittedByName(meData.participant.fullName);
      }

      try {
        const raw = localStorage.getItem(DRAFT_KEY);
        if (raw) {
          const draft = JSON.parse(raw);
          if (draft.categoryId) setCategoryId(draft.categoryId);
          if (draft.teamLeaderStatus) setTeamLeaderStatus(draft.teamLeaderStatus);
          if (draft.submittedTeamName && !meData.participant.teamName) {
            setSubmittedTeamName(draft.submittedTeamName);
          }
          if (draft.submittedByName && !meData.participant.fullName) {
            setSubmittedByName(draft.submittedByName);
          }
          if (draft.subject) setSubject(draft.subject);
          if (draft.description) setDescription(draft.description);
        }
      } catch {}
    });
  }, [router]);

  // Auto-save local draft
  useEffect(() => {
    if (submittedTicket) return;
    try {
      localStorage.setItem(
        DRAFT_KEY,
        JSON.stringify({
          categoryId,
          teamLeaderStatus,
          submittedTeamName,
          submittedByName,
          subject,
          description,
        })
      );
    } catch {}
  }, [categoryId, teamLeaderStatus, submittedTeamName, submittedByName, subject, description, submittedTicket]);

  // Live FAQ suggestions when category or subject changes
  useEffect(() => {
    if (!categoryId && subject.trim().length < 3) {
      setFaqSuggestions([]);
      return;
    }
    const timer = setTimeout(() => {
      const params = new URLSearchParams();
      if (categoryId) params.set("categoryId", categoryId);
      if (subject.trim().length >= 3) params.set("q", subject.trim().slice(0, 40));
      fetch(`/api/faqs?${params.toString()}`)
        .then((r) => (r.ok ? r.json() : { faqs: [] }))
        .then((d) => setFaqSuggestions((d.faqs || []).slice(0, 3)))
        .catch(() => {});
    }, 300);
    return () => clearTimeout(timer);
  }, [categoryId, subject]);

  const handleFileAdd = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files || []);
    if (files.length + selected.length > 3) {
      toast({
        title: "Attachment limit",
        description: "Maximum 3 attachments allowed per ticket.",
        type: "error",
      });
      return;
    }
    const valid: File[] = [];
    for (const f of selected) {
      if (!["image/png", "image/jpeg", "application/pdf"].includes(f.type)) {
        toast({
          title: "Unsupported format",
          description: `${f.name} is not PNG, JPG, JPEG, or PDF.`,
          type: "error",
        });
        continue;
      }
      if (f.size > 10 * 1024 * 1024) {
        toast({
          title: "File too large",
          description: `${f.name} exceeds the 10 MB limit.`,
          type: "error",
        });
        continue;
      }
      valid.push(f);
    }
    setFiles((prev) => [...prev, ...valid].slice(0, 3));
    e.target.value = "";
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!categoryId) {
      setError("Please select a query category.");
      return;
    }
    if (submittedTeamName.trim().length < 2) {
      setError("Please enter your team name.");
      return;
    }
    if (submittedByName.trim().length < 2) {
      setError("Please enter your full name.");
      return;
    }
    if (subject.trim().length < 5 || subject.trim().length > 150) {
      setError("Question subject must be between 5 and 150 characters.");
      return;
    }
    if (description.trim().length < 20 || description.trim().length > 5000) {
      setError("Description must be between 20 and 5,000 characters.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append("categoryId", categoryId);
      formData.append("teamLeaderStatus", teamLeaderStatus);
      formData.append("submittedTeamName", submittedTeamName.trim());
      formData.append("submittedByName", submittedByName.trim());
      formData.append("subject", subject.trim());
      formData.append("description", description.trim());
      formData.append("idempotencyKey", idempotencyKey);
      for (const f of files) {
        formData.append("attachments", f);
      }

      const res = await fetch("/api/participant/tickets", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to submit ticket.");
        return;
      }

      try {
        localStorage.removeItem(DRAFT_KEY);
      } catch {}

      setSubmittedTicket({
        id: data.ticket.id,
        ticketNumber: data.ticket.ticketNumber,
        subject: data.ticket.subject,
        category: data.ticket.category,
        createdAt: data.ticket.createdAt,
        responseWindowHours: data.responseWindowHours || 3,
      });
      toast({
        title: "Ticket submitted",
        description: `Ticket ${data.ticket.ticketNumber} created.`,
        type: "success",
      });
    } catch {
      setError("Network error while submitting ticket. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const recommendedCheckBack = useMemo(() => {
    if (!submittedTicket) return "";
    return formatIST(addHours(submittedTicket.createdAt, submittedTicket.responseWindowHours));
  }, [submittedTicket]);

  const resetForAnother = () => {
    setSubmittedTicket(null);
    setSubject("");
    setDescription("");
    setFiles([]);
    setIdempotencyKey(
      typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}`
    );
  };

  if (!participant) {
    return (
      <div className="min-h-screen bg-[var(--bg-page)] p-8">
        <div className="mx-auto max-w-3xl h-96 rounded-2xl bg-[var(--bg-muted)] animate-pulse" />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-page)]">
      <ParticipantHeader participant={participant} />

      <main className="flex-1 mx-auto w-full max-w-4xl px-4 py-8 sm:px-6">
        {submittedTicket ? (
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.35, ease: "easeOut" }}
            className="rounded-2xl border border-teal-300 bg-[var(--bg-surface)] p-6 sm:p-10 shadow-lg dark:border-teal-800"
          >
            <div className="text-center">
              <motion.div
                initial={{ scale: 0.5, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ delay: 0.1, type: "spring", stiffness: 220 }}
                className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-teal-100 text-teal-600 dark:bg-teal-950 dark:text-teal-400"
              >
                <CheckCircle2 className="h-9 w-9" />
              </motion.div>

              <h1 className="mt-4 text-2xl sm:text-3xl font-bold text-[var(--text-primary)]">
                Your query has been submitted successfully!
              </h1>

              <p className="mx-auto mt-3 max-w-xl text-sm text-[var(--text-secondary)] leading-relaxed">
                Thank you for reaching out to the HealthHack 2027 organising team. Your query has
                been received. Please check back after {submittedTicket.responseWindowHours} hours
                for an update. Response times may vary depending on the nature of your request and
                the number of pending queries.
              </p>
            </div>

            <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 p-5 text-sm">
              <div>
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  Unique Ticket ID
                </span>
                <p className="mt-0.5 font-mono text-lg font-bold text-[var(--text-primary)]">
                  {submittedTicket.ticketNumber}
                </p>
              </div>
              <div>
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  Current Status
                </span>
                <div className="mt-1">
                  <StatusBadge status="OPEN" />
                </div>
              </div>
              <div>
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  Query Category
                </span>
                <p className="mt-0.5 font-semibold text-[var(--text-primary)]">
                  {submittedTicket.category.name}
                </p>
              </div>
              <div>
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  Submission Date &amp; Time
                </span>
                <p className="mt-0.5 font-medium text-[var(--text-primary)]">
                  {formatIST(submittedTicket.createdAt)}
                </p>
              </div>
              <div className="sm:col-span-2 flex items-center gap-2 pt-2 border-t border-[var(--border-subtle)]">
                <Clock className="h-4 w-4 text-teal-600 dark:text-teal-400 shrink-0" />
                <span className="text-xs text-[var(--text-secondary)]">
                  Recommended time to check back:{" "}
                  <strong className="text-[var(--text-primary)]">{recommendedCheckBack}</strong>
                </span>
              </div>
            </div>

            <div className="mt-6 flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
              <BellOff className="h-5 w-5 shrink-0 mt-0.5" />
              <p className="font-semibold">
                You will not receive any email notifications regarding your ticket. You must
                manually revisit this portal to check its status and responses.
              </p>
            </div>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard.writeText(submittedTicket.ticketNumber);
                  setCopiedId(true);
                  toast({ title: "Ticket ID copied", type: "success" });
                }}
                className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2.5 text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-muted)]"
              >
                {copiedId ? <Check className="h-4 w-4 text-teal-600" /> : <Copy className="h-4 w-4" />}
                <span>Copy Ticket ID</span>
              </button>

              <Link
                href={`/tickets/${submittedTicket.id}`}
                className="inline-flex items-center gap-2 rounded-xl bg-[#0f294a] hover:bg-[#163a66] dark:bg-teal-600 dark:hover:bg-teal-500 px-5 py-2.5 text-sm font-semibold text-white"
              >
                View My Ticket
              </Link>

              <Link
                href="/dashboard"
                className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] px-4 py-2.5 text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-muted)]"
              >
                Return to Dashboard
              </Link>

              <button
                type="button"
                onClick={resetForAnother}
                className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-teal-600 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/40"
              >
                Submit Another Query
              </button>
            </div>
          </motion.div>
        ) : (
          <>
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] mb-6"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Dashboard
            </Link>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 sm:p-8 shadow-xs">
                <h1 className="text-2xl font-bold text-[var(--text-primary)]">
                  Ask a Question
                </h1>
                <p className="mt-1 text-sm text-[var(--text-secondary)]">
                  Submit a query to the HealthHack 2027 organising committee. Drafts are saved
                  automatically on this device.
                </p>

                <form onSubmit={handleSubmit} className="mt-6 space-y-6" noValidate>
                  {/* Field 1: Category */}
                  <div>
                    <label
                      htmlFor="categoryId"
                      className="block text-sm font-medium text-[var(--text-primary)] mb-1.5"
                    >
                      1. Query Category <span className="text-rose-500">*</span>
                    </label>
                    <select
                      id="categoryId"
                      name="categoryId"
                      required
                      value={categoryId}
                      onChange={(e) => setCategoryId(e.target.value)}
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-4 py-3 text-base text-[var(--text-primary)] min-h-12"
                    >
                      <option value="">Select a category...</option>
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Field 2: Team Leader */}
                  <fieldset>
                    <legend className="text-sm font-medium text-[var(--text-primary)] mb-2">
                      2. Are you the Team Leader? <span className="text-rose-500">*</span>
                    </legend>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      {[
                        { value: "YES", label: "Yes, I am the team leader" },
                        { value: "NO", label: "No, I am a team member" },
                        { value: "NOT_APPLICABLE", label: "Not applicable" },
                      ].map((opt) => (
                        <label
                          key={opt.value}
                          className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-3 text-sm cursor-pointer transition-colors ${
                            teamLeaderStatus === opt.value
                              ? "border-teal-500 bg-teal-50/70 text-[var(--text-primary)] dark:bg-teal-950/40"
                              : "border-[var(--border-subtle)] bg-[var(--bg-page)] text-[var(--text-secondary)]"
                          }`}
                        >
                          <input
                            type="radio"
                            name="teamLeaderStatus"
                            value={opt.value}
                            checked={teamLeaderStatus === opt.value}
                            onChange={() =>
                              setTeamLeaderStatus(opt.value as "YES" | "NO" | "NOT_APPLICABLE")
                            }
                            className="h-4 w-4"
                          />
                          <span>{opt.label}</span>
                        </label>
                      ))}
                    </div>
                  </fieldset>

                  {/* Field 3 & 4: Team Name & Full Name */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="submittedTeamName"
                        className="block text-sm font-medium text-[var(--text-primary)] mb-1.5"
                      >
                        3. Team Name <span className="text-rose-500">*</span>
                      </label>
                      <input
                        id="submittedTeamName"
                        name="submittedTeamName"
                        type="text"
                        required
                        maxLength={120}
                        value={submittedTeamName}
                        onChange={(e) => setSubmittedTeamName(e.target.value)}
                        placeholder="Your team name"
                        className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-4 py-3 text-base text-[var(--text-primary)] min-h-12"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="submittedByName"
                        className="block text-sm font-medium text-[var(--text-primary)] mb-1.5"
                      >
                        4. Your Full Name <span className="text-rose-500">*</span>
                      </label>
                      <input
                        id="submittedByName"
                        name="submittedByName"
                        type="text"
                        required
                        maxLength={120}
                        autoComplete="name"
                        value={submittedByName}
                        onChange={(e) => setSubmittedByName(e.target.value)}
                        placeholder="Your full name"
                        className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-4 py-3 text-base text-[var(--text-primary)] min-h-12"
                      />
                    </div>
                  </div>

                  {/* Field 5: Subject */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label
                        htmlFor="subject"
                        className="block text-sm font-medium text-[var(--text-primary)]"
                      >
                        5. Question Subject <span className="text-rose-500">*</span>
                      </label>
                      <span className="text-xs text-[var(--text-secondary)]">
                        {subject.length}/150
                      </span>
                    </div>
                    <input
                      id="subject"
                      name="subject"
                      type="text"
                      required
                      maxLength={150}
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      placeholder="e.g. Request to reschedule our project review"
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-4 py-3 text-base text-[var(--text-primary)] min-h-12"
                    />
                  </div>

                  {/* Field 6: Description */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label
                        htmlFor="description"
                        className="block text-sm font-medium text-[var(--text-primary)]"
                      >
                        6. Describe Your Question or Issue <span className="text-rose-500">*</span>
                      </label>
                      <span className="text-xs text-[var(--text-secondary)]">
                        {description.length}/5,000
                      </span>
                    </div>
                    <textarea
                      id="description"
                      name="description"
                      required
                      rows={6}
                      minLength={20}
                      maxLength={5000}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Provide clear details so our team can assist you quickly (minimum 20 characters)..."
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-page)] px-4 py-3 text-base text-[var(--text-primary)]"
                    />
                  </div>

                  {/* Field 7: Attachments */}
                  <div>
                    <label className="block text-sm font-medium text-[var(--text-primary)] mb-1.5">
                      7. Attachments (Optional)
                    </label>
                    <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-page)] p-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="text-xs text-[var(--text-secondary)]">
                          PNG, JPG, JPEG, or PDF. Max 10 MB per file, up to 3 files.
                        </div>
                        <label className="inline-flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-muted)] cursor-pointer shrink-0">
                          <Upload className="h-4 w-4" />
                          <span>Add File ({files.length}/3)</span>
                          <input
                            type="file"
                            multiple
                            accept=".png,.jpg,.jpeg,.pdf,image/png,image/jpeg,application/pdf"
                            onChange={handleFileAdd}
                            className="sr-only"
                          />
                        </label>
                      </div>

                      {files.length > 0 && (
                        <ul className="mt-3 space-y-2">
                          {files.map((f, idx) => (
                            <li
                              key={`${f.name}-${idx}`}
                              className="flex items-center justify-between rounded-lg bg-[var(--bg-muted)] px-3 py-2 text-xs"
                            >
                              <span className="flex items-center gap-2 truncate text-[var(--text-primary)]">
                                <FileText className="h-4 w-4 text-teal-600 shrink-0" />
                                <span className="truncate">{f.name}</span>
                                <span className="text-[var(--text-secondary)]">
                                  ({(f.size / 1024).toFixed(0)} KB)
                                </span>
                              </span>
                              <button
                                type="button"
                                onClick={() => setFiles((prev) => prev.filter((_, i) => i !== idx))}
                                aria-label={`Remove ${f.name}`}
                                className="p-1 text-[var(--text-secondary)] hover:text-rose-600"
                              >
                                <X className="h-4 w-4" />
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>

                  {/* Final Confirmation */}
                  <div className="rounded-xl bg-[var(--bg-muted)] p-4 text-xs text-[var(--text-secondary)] leading-relaxed">
                    By submitting this query, you understand that the HealthHack support team may
                    take at least 3 hours to review your request. Please revisit this portal to
                    check the response. No email notifications will be sent.
                  </div>

                  {error && (
                    <p
                      role="alert"
                      className="rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:bg-rose-950/50 dark:text-rose-300"
                    >
                      {error}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-60 px-6 py-3.5 text-sm font-semibold text-white shadow-sm transition-colors min-h-12"
                  >
                    <Send className="h-4 w-4" />
                    <span>{submitting ? "Submitting Ticket..." : "Submit Ticket"}</span>
                  </button>
                </form>
              </div>

              {/* Sidebar: Suggested FAQs */}
              <aside className="space-y-4">
                <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
                  <div className="flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
                    <HelpCircle className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                    <span>Helpful Answers</span>
                  </div>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">
                    Relevant FAQs appear here as you choose a category or type your subject.
                  </p>

                  {faqSuggestions.length === 0 ? (
                    <p className="mt-4 text-xs text-[var(--text-secondary)] italic">
                      Select a category to see related answers before submitting.
                    </p>
                  ) : (
                    <div className="mt-4 space-y-3">
                      {faqSuggestions.map((f) => (
                        <div
                          key={f.id}
                          className="rounded-xl bg-[var(--bg-muted)]/70 p-3.5 text-xs space-y-1.5"
                        >
                          <p className="font-semibold text-[var(--text-primary)]">{f.question}</p>
                          <p className="text-[var(--text-secondary)] leading-relaxed">{f.answer}</p>
                        </div>
                      ))}
                    </div>
                  )}

                  <Link
                    href="/faq"
                    className="mt-4 inline-block text-xs font-semibold text-teal-600 dark:text-teal-400 hover:underline"
                  >
                    Browse all FAQs →
                  </Link>
                </div>
              </aside>
            </div>
          </>
        )}
      </main>
    </div>
  );
}

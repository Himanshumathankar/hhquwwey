"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Save, Plus, HelpCircle, FolderTree } from "lucide-react";
import { AdminShell, AdminUserSession } from "@/components/admin/admin-shell";
import { useToast } from "@/components/ui/toast";
import { PERMISSIONS, PRIORITY_LABELS } from "@/lib/constants";

interface SettingsForm {
  eventName: string;
  ticketIdPrefix: string;
  responseWindowHours: number;
  defaultPriority: string;
  maxAttachmentsPerTicket: number;
  maxAttachmentSizeMb: number;
  maintenanceMode: boolean;
  allowNewSubmissions: boolean;
  allowTicketReopening: boolean;
  autoCategoryRouting: boolean;
  welcomeMessage: string;
  participantInstructions: string;
}

interface FaqAdminRow {
  id: string;
  question: string;
  answer: string;
  isPublished: boolean;
  category: { id: string; name: string } | null;
}

interface CategoryAdminRow {
  id: string;
  name: string;
  isActive: boolean;
}

function SettingsContent({ admin }: { admin: AdminUserSession }) {
  const { toast } = useToast();
  const [settings, setSettings] = useState<SettingsForm | null>(null);
  const [faqs, setFaqs] = useState<FaqAdminRow[]>([]);
  const [categories, setCategories] = useState<CategoryAdminRow[]>([]);

  const [newCatName, setNewCatName] = useState("");
  const [newFaqQ, setNewFaqQ] = useState("");
  const [newFaqA, setNewFaqA] = useState("");
  const [newFaqCat, setNewFaqCat] = useState("");

  const canSettings = admin.permissions.includes(PERMISSIONS.SETTINGS_MANAGE);
  const canFaqs = admin.permissions.includes(PERMISSIONS.FAQS_MANAGE);

  const load = useCallback(async () => {
    const [sRes, fRes, cRes] = await Promise.all([
      canSettings ? fetch("/api/admin/settings") : Promise.resolve(null),
      fetch("/api/admin/faqs"),
      fetch("/api/admin/categories"),
    ]);
    if (sRes && sRes.ok) {
      const d = await sRes.json();
      setSettings(d.settings);
    }
    if (fRes.ok) {
      const d = await fRes.json();
      setFaqs(d.faqs || []);
    }
    if (cRes.ok) {
      const d = await cRes.json();
      setCategories(d.categories || []);
    }
  }, [canSettings]);

  useEffect(() => {
    load();
  }, [load]);

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    const res = await fetch("/api/admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(settings),
    });
    if (res.ok) {
      toast({ title: "Settings saved", type: "success" });
    } else {
      toast({ title: "Failed to save settings", type: "error" });
    }
  };

  const addCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    const res = await fetch("/api/admin/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: newCatName.trim() }),
    });
    if (res.ok) {
      setNewCatName("");
      toast({ title: "Category added", type: "success" });
      load();
    }
  };

  const addFaq = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFaqQ.trim() || !newFaqA.trim()) return;
    const res = await fetch("/api/admin/faqs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        question: newFaqQ.trim(),
        answer: newFaqA.trim(),
        categoryId: newFaqCat || null,
        isPublished: true,
      }),
    });
    if (res.ok) {
      setNewFaqQ("");
      setNewFaqA("");
      toast({ title: "FAQ published", type: "success" });
      load();
    }
  };

  const toggleFaqPublish = async (f: FaqAdminRow) => {
    const res = await fetch("/api/admin/faqs", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: f.id, isPublished: !f.isPublished }),
    });
    if (res.ok) {
      toast({ title: f.isPublished ? "FAQ unpublished" : "FAQ published", type: "info" });
      load();
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-[var(--text-primary)]">
          System Settings, Categories &amp; FAQs
        </h1>
        <p className="text-xs text-[var(--text-secondary)]">
          Configure portal behavior, maintenance mode, query categories, and FAQ content
        </p>
      </div>

      {canSettings && settings && (
        <form
          onSubmit={saveSettings}
          className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-5"
        >
          <h2 className="text-sm font-bold text-[var(--text-primary)]">General Configuration</h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
            <div>
              <label className="block text-[var(--text-secondary)] mb-1">Event Name</label>
              <input
                type="text"
                value={settings.eventName}
                onChange={(e) => setSettings({ ...settings, eventName: e.target.value })}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2"
              />
            </div>

            <div>
              <label className="block text-[var(--text-secondary)] mb-1">Ticket ID Prefix</label>
              <input
                type="text"
                value={settings.ticketIdPrefix}
                onChange={(e) => setSettings({ ...settings, ticketIdPrefix: e.target.value })}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 font-mono"
              />
            </div>

            <div>
              <label className="block text-[var(--text-secondary)] mb-1">
                Response Window (Hours)
              </label>
              <input
                type="number"
                min={1}
                max={72}
                value={settings.responseWindowHours}
                onChange={(e) =>
                  setSettings({ ...settings, responseWindowHours: Number(e.target.value) })
                }
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2"
              />
            </div>

            <div>
              <label className="block text-[var(--text-secondary)] mb-1">Default Priority</label>
              <select
                value={settings.defaultPriority}
                onChange={(e) => setSettings({ ...settings, defaultPriority: e.target.value })}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2"
              >
                {Object.entries(PRIORITY_LABELS).map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[var(--text-secondary)] mb-1">
                Max Attachments / Ticket
              </label>
              <input
                type="number"
                min={1}
                max={10}
                value={settings.maxAttachmentsPerTicket}
                onChange={(e) =>
                  setSettings({ ...settings, maxAttachmentsPerTicket: Number(e.target.value) })
                }
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2"
              />
            </div>

            <div>
              <label className="block text-[var(--text-secondary)] mb-1">
                Max Attachment Size (MB)
              </label>
              <input
                type="number"
                min={1}
                max={50}
                value={settings.maxAttachmentSizeMb}
                onChange={(e) =>
                  setSettings({ ...settings, maxAttachmentSizeMb: Number(e.target.value) })
                }
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block text-[var(--text-secondary)] mb-1">
                Support Centre Welcome Message
              </label>
              <textarea
                rows={3}
                value={settings.welcomeMessage}
                onChange={(e) => setSettings({ ...settings, welcomeMessage: e.target.value })}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3"
              />
            </div>
            <div>
              <label className="block text-[var(--text-secondary)] mb-1">
                Participant Instructions
              </label>
              <textarea
                rows={3}
                value={settings.participantInstructions}
                onChange={(e) =>
                  setSettings({ ...settings, participantInstructions: e.target.value })
                }
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-5 text-xs">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.allowNewSubmissions}
                onChange={(e) =>
                  setSettings({ ...settings, allowNewSubmissions: e.target.checked })
                }
              />
              <span>Allow New Ticket Submissions</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.allowTicketReopening}
                onChange={(e) =>
                  setSettings({ ...settings, allowTicketReopening: e.target.checked })
                }
              />
              <span>Allow Participant Ticket Reopening</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.autoCategoryRouting}
                onChange={(e) =>
                  setSettings({ ...settings, autoCategoryRouting: e.target.checked })
                }
              />
              <span>Auto Category-Based Department Routing</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer text-rose-600 dark:text-rose-400 font-semibold">
              <input
                type="checkbox"
                checked={settings.maintenanceMode}
                onChange={(e) =>
                  setSettings({ ...settings, maintenanceMode: e.target.checked })
                }
              />
              <span>Maintenance Mode</span>
            </label>
          </div>

          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-xl bg-teal-600 hover:bg-teal-700 px-5 py-2.5 text-xs font-semibold text-white"
          >
            <Save className="h-4 w-4" />
            Save Configuration
          </button>
        </form>
      )}

      {/* Categories */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-sm font-bold flex items-center gap-2">
            <FolderTree className="h-4 w-4 text-teal-600" />
            Query Categories ({categories.length})
          </h2>
          <form onSubmit={addCategory} className="flex gap-2">
            <input
              type="text"
              placeholder="New category name..."
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-1.5 text-xs"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-lg bg-[#0f294a] dark:bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white"
            >
              <Plus className="h-3.5 w-3.5" /> Add
            </button>
          </form>
        </div>
        <div className="flex flex-wrap gap-2">
          {categories.map((c) => (
            <span
              key={c.id}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 px-3 py-1.5 text-xs font-medium"
            >
              {c.name}
            </span>
          ))}
        </div>
      </section>

      {/* FAQ Management */}
      {canFaqs && (
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-4">
          <h2 className="text-sm font-bold flex items-center gap-2">
            <HelpCircle className="h-4 w-4 text-teal-600" />
            Frequently Asked Questions CMS
          </h2>

          <form onSubmit={addFaq} className="grid grid-cols-1 gap-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                required
                placeholder="FAQ Question"
                value={newFaqQ}
                onChange={(e) => setNewFaqQ(e.target.value)}
                className="sm:col-span-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2"
              />
              <select
                value={newFaqCat}
                onChange={(e) => setNewFaqCat(e.target.value)}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2"
              >
                <option value="">General (No Category)</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <textarea
              rows={2}
              required
              placeholder="FAQ Answer"
              value={newFaqA}
              onChange={(e) => setNewFaqA(e.target.value)}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] p-3"
            />
            <div>
              <button
                type="submit"
                className="rounded-xl bg-teal-600 hover:bg-teal-700 px-4 py-2 font-semibold text-white"
              >
                Add &amp; Publish FAQ
              </button>
            </div>
          </form>

          <div className="divide-y divide-[var(--border-subtle)]">
            {faqs.map((f) => (
              <div key={f.id} className="py-3 flex items-start justify-between gap-4 text-xs">
                <div>
                  <p className="font-semibold text-[var(--text-primary)]">{f.question}</p>
                  <p className="mt-0.5 text-[var(--text-secondary)]">{f.answer}</p>
                </div>
                <button
                  type="button"
                  onClick={() => toggleFaqPublish(f)}
                  className={`shrink-0 rounded-lg px-2.5 py-1 font-semibold ${
                    f.isPublished
                      ? "bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300"
                      : "bg-[var(--bg-muted)] text-[var(--text-secondary)]"
                  }`}
                >
                  {f.isPublished ? "Published" : "Draft"}
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

export default function AdminSettingsPage() {
  return <AdminShell>{(admin) => <SettingsContent admin={admin} />}</AdminShell>;
}

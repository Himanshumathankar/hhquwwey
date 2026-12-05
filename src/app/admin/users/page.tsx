"use client";

import React, { useCallback, useEffect, useState } from "react";
import { UserPlus, Building2, Shield } from "lucide-react";
import { AdminShell, AdminUserSession } from "@/components/admin/admin-shell";
import { useToast } from "@/components/ui/toast";
import { PERMISSIONS } from "@/lib/constants";

interface AdminUserRow {
  id: string;
  email: string;
  fullName: string;
  isActive: boolean;
  role: { id: string; slug: string; name: string };
  departmentMembers: Array<{ department: { id: string; name: string } }>;
}

interface RoleRow {
  id: string;
  slug: string;
  name: string;
  permissionIds: string[];
}

interface DepartmentRow {
  id: string;
  name: string;
  description: string | null;
  _count: { tickets: number };
}

function UsersAndTeamsContent({ admin }: { admin: AdminUserSession }) {
  const { toast } = useToast();
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [roles, setRoles] = useState<RoleRow[]>([]);
  const [departments, setDepartments] = useState<DepartmentRow[]>([]);

  const [newEmail, setNewEmail] = useState("");
  const [newName, setNewName] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRoleId, setNewRoleId] = useState("");
  const [newDeptName, setNewDeptName] = useState("");

  const canManageUsers = admin.permissions.includes(PERMISSIONS.USERS_MANAGE);
  const canManageDepts = admin.permissions.includes(PERMISSIONS.DEPARTMENTS_MANAGE);

  const load = useCallback(async () => {
    const [uRes, rRes, dRes] = await Promise.all([
      fetch("/api/admin/users"),
      fetch("/api/admin/roles"),
      fetch("/api/admin/departments"),
    ]);
    if (uRes.ok) {
      const d = await uRes.json();
      setUsers(d.users || []);
    }
    if (rRes.ok) {
      const d = await rRes.json();
      setRoles(d.roles || []);
      if (!newRoleId && d.roles?.[0]) setNewRoleId(d.roles[0].id);
    }
    if (dRes.ok) {
      const d = await dRes.json();
      setDepartments(d.departments || []);
    }
  }, [newRoleId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: newEmail,
        fullName: newName,
        password: newPassword,
        roleId: newRoleId,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast({ title: "Create failed", description: data.error, type: "error" });
      return;
    }
    setNewEmail("");
    setNewName("");
    setNewPassword("");
    toast({ title: "Admin user created", type: "success" });
    load();
  };

  const toggleActive = async (u: AdminUserRow) => {
    const res = await fetch(`/api/admin/users/${u.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !u.isActive }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast({ title: "Update failed", description: data.error, type: "error" });
      return;
    }
    toast({ title: u.isActive ? "Account deactivated" : "Account activated", type: "success" });
    load();
  };

  const handleCreateDept = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDeptName.trim()) return;
    const res = await fetch("/api/admin/departments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: newDeptName.trim() }),
    });
    if (res.ok) {
      setNewDeptName("");
      toast({ title: "Department created", type: "success" });
      load();
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-[var(--text-primary)]">
          Support Team, Roles &amp; Departments
        </h1>
        <p className="text-xs text-[var(--text-secondary)]">
          Manage committee accounts, role-based access control, and support departments
        </p>
      </div>

      {canManageUsers && (
        <form
          onSubmit={handleCreateUser}
          className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4"
        >
          <h2 className="text-sm font-bold flex items-center gap-2">
            <UserPlus className="h-4 w-4 text-teal-600" />
            Create Administrator / Support Account
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <input
              type="text"
              required
              placeholder="Full Name"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs"
            />
            <input
              type="email"
              required
              placeholder="Email Address"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs"
            />
            <input
              type="password"
              required
              minLength={8}
              placeholder="Password (min 8 chars)"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs"
            />
            <select
              value={newRoleId}
              onChange={(e) => setNewRoleId(e.target.value)}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-2 text-xs"
            >
              {roles.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>
          <button
            type="submit"
            className="rounded-xl bg-teal-600 hover:bg-teal-700 px-4 py-2 text-xs font-semibold text-white"
          >
            Create Account
          </button>
        </form>
      )}

      {/* Users Table */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 text-[11px] uppercase text-[var(--text-secondary)]">
            <tr>
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Email</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3">Departments</th>
              <th className="px-4 py-3">Status</th>
              {canManageUsers && <th className="px-4 py-3 text-right">Action</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)]">
            {users.map((u) => (
              <tr key={u.id}>
                <td className="px-4 py-3 font-semibold">{u.fullName}</td>
                <td className="px-4 py-3">{u.email}</td>
                <td className="px-4 py-3">
                  <span className="inline-flex items-center gap-1 rounded-md bg-[var(--bg-muted)] px-2 py-0.5 font-medium">
                    <Shield className="h-3 w-3 text-teal-600" />
                    {u.role.name}
                  </span>
                </td>
                <td className="px-4 py-3 text-[var(--text-secondary)]">
                  {u.departmentMembers.map((dm) => dm.department.name).join(", ") || "All / None"}
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      u.isActive
                        ? "bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300"
                        : "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300"
                    }`}
                  >
                    {u.isActive ? "Active" : "Inactive"}
                  </span>
                </td>
                {canManageUsers && (
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => toggleActive(u)}
                      className="rounded-lg border border-[var(--border-subtle)] px-2.5 py-1 text-xs font-medium hover:bg-[var(--bg-muted)]"
                    >
                      {u.isActive ? "Deactivate" : "Activate"}
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Departments */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-sm font-bold flex items-center gap-2">
            <Building2 className="h-4 w-4 text-teal-600" />
            Support Departments
          </h2>
          {canManageDepts && (
            <form onSubmit={handleCreateDept} className="flex gap-2">
              <input
                type="text"
                placeholder="New department name..."
                value={newDeptName}
                onChange={(e) => setNewDeptName(e.target.value)}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-page)] px-3 py-1.5 text-xs"
              />
              <button
                type="submit"
                className="rounded-lg bg-[#0f294a] dark:bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white"
              >
                Add
              </button>
            </form>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {departments.map((d) => (
            <div key={d.id} className="rounded-xl border border-[var(--border-subtle)] p-3.5 text-xs">
              <p className="font-bold text-[var(--text-primary)]">{d.name}</p>
              <p className="mt-1 text-[var(--text-secondary)]">{d.description || "Support unit"}</p>
              <p className="mt-2 font-mono text-[11px] text-teal-600 dark:text-teal-400">
                {d._count.tickets} tickets routed
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function AdminUsersPage() {
  return <AdminShell>{(admin) => <UsersAndTeamsContent admin={admin} />}</AdminShell>;
}

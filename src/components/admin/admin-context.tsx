"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { AdminUserSession } from "./admin-shell";

interface RefOption {
  id: string;
  name?: string;
  fullName?: string;
}

interface AdminContextValue {
  admin: AdminUserSession | null;
  loading: boolean;
  categories: Array<{ id: string; name: string }>;
  departments: Array<{ id: string; name: string }>;
  admins: Array<{ id: string; fullName: string }>;
  refreshReferenceData: () => Promise<void>;
  clearAdmin: () => void;
}

const AdminContext = createContext<AdminContextValue | null>(null);

export function AdminProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();

  const [admin, setAdmin] = useState<AdminUserSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [categories, setCategories] = useState<Array<{ id: string; name: string }>>([]);
  const [departments, setDepartments] = useState<Array<{ id: string; name: string }>>([]);
  const [admins, setAdmins] = useState<Array<{ id: string; fullName: string }>>([]);

  const isLoginPage = pathname === "/admin/login";

  const loadAll = useCallback(async () => {
    if (isLoginPage) {
      setLoading(false);
      return;
    }
    try {
      const [meRes, catRes, deptRes, userRes] = await Promise.all([
        fetch("/api/admin/auth/me"),
        fetch("/api/categories"),
        fetch("/api/admin/departments"),
        fetch("/api/admin/users"),
      ]);

      if (!meRes.ok) {
        setAdmin(null);
        router.replace("/admin/login");
        return;
      }

      const [meData, catData, deptData, userData] = await Promise.all([
        meRes.json(),
        catRes.ok ? catRes.json() : { categories: [] },
        deptRes.ok ? deptRes.json() : { departments: [] },
        userRes.ok ? userRes.json() : { users: [] },
      ]);

      if (!meData?.authenticated) {
        setAdmin(null);
        router.replace("/admin/login");
        return;
      }

      setAdmin(meData.admin);
      setCategories((catData.categories || []) as Array<{ id: string; name: string }>);
      setDepartments((deptData.departments || []) as Array<{ id: string; name: string }>);
      setAdmins(
        ((userData.users || []) as RefOption[]).map((u) => ({
          id: u.id,
          fullName: u.fullName || "",
        }))
      );
    } finally {
      setLoading(false);
    }
  }, [isLoginPage, router]);

  useEffect(() => {
    if (!admin && !isLoginPage) {
      loadAll();
    } else if (isLoginPage) {
      setLoading(false);
    }
  }, [admin, isLoginPage, loadAll]);

  const refreshReferenceData = useCallback(async () => {
    const [catRes, deptRes, userRes] = await Promise.all([
      fetch("/api/categories"),
      fetch("/api/admin/departments"),
      fetch("/api/admin/users"),
    ]);
    if (catRes.ok) {
      const d = await catRes.json();
      setCategories(d.categories || []);
    }
    if (deptRes.ok) {
      const d = await deptRes.json();
      setDepartments(d.departments || []);
    }
    if (userRes.ok) {
      const d = await userRes.json();
      setAdmins(d.users || []);
    }
  }, []);

  const clearAdmin = useCallback(() => {
    setAdmin(null);
  }, []);

  return (
    <AdminContext.Provider
      value={{
        admin,
        loading,
        categories,
        departments,
        admins,
        refreshReferenceData,
        clearAdmin,
      }}
    >
      {children}
    </AdminContext.Provider>
  );
}

export function useAdminContext() {
  const ctx = useContext(AdminContext);
  if (!ctx) {
    throw new Error("useAdminContext must be used inside AdminProvider");
  }
  return ctx;
}

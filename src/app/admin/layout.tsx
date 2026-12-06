import React from "react";
import { AdminProvider } from "@/components/admin/admin-context";

export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return <AdminProvider>{children}</AdminProvider>;
}

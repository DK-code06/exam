import type { Metadata } from "next";
import { AdminDashboard } from "@/components/AdminDashboard";
import { isAdminAuthenticated } from "@/lib/auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin Dashboard — Infosys Aptitude Test",
};

export default function AdminPage() {
  const authenticated = isAdminAuthenticated();
  return <AdminDashboard initialAuthenticated={authenticated} />;
}

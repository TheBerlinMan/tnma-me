import type { Metadata } from "next";
import Landing from "@/app/(root)/components/Landing";
import AdminLogin from "@/app/admin/AdminLogin";
import { notFound } from "next/navigation";
import { adminEnabled, isAdmin } from "@/lib/admin-auth";

// Checked on every request: nothing of the admin view is cached or rendered
// ahead of time.
export const dynamic = "force-dynamic";

// Keep it out of search engines.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

/**
 * The admin view, behind the password (see lib/admin-auth.ts): the landing
 * page, kept under /admin, with the admin tools added.
 */
const Admin = async ({
  searchParams,
}: {
  searchParams: Promise<{ view?: string | string[] }>;
}) => {
  // Switched off here (production, or not turned on): no such page.
  if (!adminEnabled()) notFound();
  if (!(await isAdmin())) return <AdminLogin />;
  const { view } = await searchParams;
  return <Landing view={view} homeHref="/admin" admin />;
};

export default Admin;

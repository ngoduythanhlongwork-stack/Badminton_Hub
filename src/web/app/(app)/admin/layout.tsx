import type { ReactNode } from "react";
import { AdminNav } from "@/components/admin/admin-nav";
import { requireAdmin } from "@/lib/admin/require";

/*
 * The Admin console's frame (plan F10) inside the app frame: the menu in a 14rem column from 1024px, a
 * row above the page below that. Desktop first, usable at 768px. Anyone without an admin permission gets
 * the app's "Không tìm thấy trang" (404) instead, from requireAdmin.
 */
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const access = await requireAdmin();
  return (
    <div className="space-y-8 lg:grid lg:grid-cols-[14rem_minmax(0,1fr)] lg:items-start lg:gap-12 lg:space-y-0">
      <AdminNav sections={[...access.sections]} />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

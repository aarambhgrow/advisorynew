import "./admin.css";
import { MfaGate } from "@/components/MfaGate";
import { AppShell } from "@/components/app/AppShell";
import { ADMIN_NAV } from "@/lib/nav";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="admin-portal">
      <MfaGate />
      <AppShell title="Admin" items={ADMIN_NAV}>{children}</AppShell>
    </div>
  );
}

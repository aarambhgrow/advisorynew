import "../admin/admin.css";
import "./operations.css";
import { MfaGate } from "@/components/MfaGate";
import { AppShell } from "@/components/app/AppShell";
import { OPS_NAV } from "@/lib/nav";

export default function OpsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="admin-portal ops-portal">
      <MfaGate />
      <AppShell title="Operations" items={OPS_NAV}>{children}</AppShell>
    </div>
  );
}

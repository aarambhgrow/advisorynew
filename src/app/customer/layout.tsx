import "./customer.css";
import { AppShell } from "@/components/app/AppShell";
import { CUSTOMER_NAV } from "@/lib/nav";

export default function CustomerLayout({ children }: { children: React.ReactNode }) {
  return <div className="customer-portal"><AppShell title="Customer" items={CUSTOMER_NAV}>{children}</AppShell></div>;
}

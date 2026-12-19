"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const labels: Record<string, string> = {
  admin: "Admin",
  ops: "Operations",
  customer: "Customer",
  services: "Services",
  packages: "Packages",
  coupons: "Coupons",
  workflows: "Workflows",
  forms: "Forms",
  enquiries: "Enquiries",
  customers: "Customers",
  employees: "Employees",
  roles: "Roles",
  orders: "Orders",
  finance: "Finance",
  reports: "Reports",
  notifications: "Notifications",
  media: "Media",
  cms: "CMS",
  audit: "Audit",
  settings: "Settings",
  queue: "Work queue",
  profile: "Profile",
  businesses: "Businesses",
  documents: "Documents",
  downloads: "Downloads",
  queries: "Support",
};

export function Breadcrumbs() {
  const pathname = usePathname();
  const parts = pathname.split("/").filter(Boolean);
  return (
    <nav aria-label="Breadcrumb" className="min-w-0 truncate text-sm text-muted-foreground">
      <ol className="flex min-w-0 items-center gap-1">
        {parts.map((part, index) => {
          const href = `/${parts.slice(0, index + 1).join("/")}`;
          const last = index === parts.length - 1;
          const label = labels[part] || (part.length > 12 ? "Record" : part);
          return (
            <li key={href} className="flex min-w-0 items-center gap-1">
              {index > 0 ? <span aria-hidden="true">/</span> : null}
              {last ? <span className="truncate font-medium text-foreground">{label}</span> : <Link href={href} className="truncate hover:text-foreground">{label}</Link>}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

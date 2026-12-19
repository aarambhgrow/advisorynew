"use client";

import Link from "next/link";
import {
  LayoutDashboard,
  User,
  Building2,
  ShoppingBag,
  FileText,
  Download,
  MessageSquare,
  Settings,
  Layers,
  Package,
  Workflow,
  ClipboardList,
  Users,
  UserCog,
  Shield,
  Receipt,
  BarChart3,
  Bell,
  Image,
  ScrollText,
  Briefcase,
  Ticket,
} from "lucide-react";

const icons: Record<string, typeof LayoutDashboard> = {
  Dashboard: LayoutDashboard,
  Profile: User,
  "My businesses": Building2,
  "My orders": ShoppingBag,
  Documents: FileText,
  Downloads: Download,
  Support: MessageSquare,
  Services: Layers,
  Packages: Package,
  Coupons: Ticket,
  Workflows: Workflow,
  Forms: ClipboardList,
  Customers: Users,
  Employees: UserCog,
  Roles: Shield,
  Orders: ShoppingBag,
  Finance: Receipt,
  Reports: BarChart3,
  Notifications: Bell,
  Media: Image,
  CMS: FileText,
  Audit: ScrollText,
  Settings: Settings,
  Operations: Briefcase,
  "Work dashboard": LayoutDashboard,
  "Work queue": ClipboardList,
  Admin: Settings,
};

export function PortalNav({ title, links }: { title: string; links: { href: string; label: string }[] }) {
  return (
    <aside className="w-full border-b border-border bg-card md:min-h-screen md:w-64 md:border-r md:border-b-0">
      <div className="px-4 py-4">
        <p className="font-semibold">{title}</p>
        <nav className="mt-4 flex flex-wrap gap-2 md:flex-col">
          {links.map((link) => {
            const Icon = icons[link.label] || LayoutDashboard;
            return (
              <Link key={link.href} href={link.href} className="inline-flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-muted">
                <Icon className="h-4 w-4" />
                {link.label}
              </Link>
            );
          })}
          <Link href="/" className="inline-flex items-center rounded-lg px-2 py-1.5 text-sm hover:bg-muted">Website</Link>
        </nav>
      </div>
    </aside>
  );
}

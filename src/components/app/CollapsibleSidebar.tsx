"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import {
  LayoutDashboard, Layers, Package, Ticket, Workflow, ClipboardList, Users, UserCog, Shield,
  ShoppingBag, Receipt, BarChart3, Bell, Image as ImageIcon, FileText, ScrollText, Settings, Briefcase,
  User, Building2, Download, MessageSquare,
} from "lucide-react";
import {
  Sidebar, SidebarContent, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader,
  SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarRail, useSidebar,
} from "@/components/ui/sidebar";
import { canSeeNav, type NavItem } from "@/lib/nav";

const icons: Record<string, typeof LayoutDashboard> = {
  Dashboard: LayoutDashboard,
  Services: Layers,
  Packages: Package,
  Coupons: Ticket,
  Workflows: Workflow,
  Forms: ClipboardList,
  Enquiries: MessageSquare,
  Customers: Users,
  Employees: UserCog,
  Roles: Shield,
  Orders: ShoppingBag,
  Finance: Receipt,
  Reports: BarChart3,
  Notifications: Bell,
  Media: ImageIcon,
  CMS: FileText,
  Audit: ScrollText,
  Settings: Settings,
  Operations: Briefcase,
  "Work dashboard": LayoutDashboard,
  "Work queue": ClipboardList,
  Admin: Settings,
  Profile: User,
  "My businesses": Building2,
  "My orders": ShoppingBag,
  Documents: FileText,
  Downloads: Download,
  Support: MessageSquare,
};

export function CollapsibleSidebar({
  title,
  items,
  permissions,
  roles,
}: {
  title: string;
  items: NavItem[];
  permissions: { code: string }[];
  roles: string[];
}) {
  const pathname = usePathname();
  const { setOpenMobile, isMobile } = useSidebar();
  useEffect(() => {
    if (isMobile) setOpenMobile(false);
  }, [pathname, isMobile, setOpenMobile]);

  const visible = items.filter((item) => canSeeNav(item, permissions, roles));
  const groups = [...new Set(visible.map((item) => item.group))];

  return (
    <Sidebar collapsible="icon" className="border-r border-sidebar-border">
      <SidebarHeader className="border-b border-sidebar-border">
        <Link href={items[0]?.href || "/"} className="flex items-center gap-2 px-2 py-1">
          <Image src="/images/logo.png" alt="AarambhGrow" width={140} height={48} className="h-8 w-auto group-data-[collapsible=icon]:hidden" />
          <Image src="/images/logo-circle.png" alt="" width={32} height={32} className="hidden size-8 group-data-[collapsible=icon]:block" />
          <span className="sr-only">{title}</span>
        </Link>
      </SidebarHeader>
      <SidebarContent>
        {groups.map((group) => (
          <SidebarGroup key={group}>
            <SidebarGroupLabel>{group}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {visible.filter((item) => item.group === group).map((item) => {
                  const Icon = icons[item.label] || LayoutDashboard;
                  const active = pathname === item.href || (item.href !== "/admin" && item.href !== "/ops" && item.href !== "/customer" && pathname.startsWith(`${item.href}/`));
                  return (
                    <SidebarMenuItem key={item.href}>
                      <SidebarMenuButton asChild isActive={active} tooltip={item.label}>
                        <Link href={item.href} aria-current={active ? "page" : undefined}>
                          <Icon />
                          <span>{item.label}</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>
      <SidebarRail />
    </Sidebar>
  );
}

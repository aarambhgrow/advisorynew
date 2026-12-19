export type NavItem = {
  href: string;
  label: string;
  permission?: string;
  allScopesOnly?: boolean;
  group: string;
};

export const ADMIN_NAV: NavItem[] = [
  { href: "/admin", label: "Dashboard", permission: "dashboard.view", group: "Overview" },
  { href: "/admin/services", label: "Services", permission: "services.view", group: "Catalogue" },
  { href: "/admin/packages", label: "Packages", permission: "packages.view", group: "Catalogue" },
  { href: "/admin/coupons", label: "Coupons", permission: "coupons.view", group: "Catalogue" },
  { href: "/admin/workflows", label: "Workflows", permission: "workflows.view", group: "Fulfillment" },
  { href: "/admin/forms", label: "Forms", permission: "forms.view", group: "Fulfillment" },
  { href: "/admin/orders", label: "Orders", permission: "orders.view", group: "Fulfillment" },
  { href: "/admin/enquiries", label: "Enquiries", permission: "queries.view", allScopesOnly: true, group: "People" },
  { href: "/admin/customers", label: "Customers", permission: "customers.view", group: "People" },
  { href: "/admin/employees", label: "Employees", permission: "employees.view", group: "People" },
  { href: "/admin/roles", label: "Roles", permission: "roles.view", group: "People" },
  { href: "/admin/finance", label: "Finance", permission: "payments.view", group: "Money" },
  { href: "/admin/reports", label: "Reports", permission: "reports.view", group: "Money" },
  { href: "/admin/notifications", label: "Notifications", permission: "notifications.view", group: "Content" },
  { href: "/admin/media", label: "Media", permission: "media.view", group: "Content" },
  { href: "/admin/cms", label: "CMS", permission: "cms.view", group: "Content" },
  { href: "/admin/audit", label: "Audit", permission: "audit.view", group: "System" },
  { href: "/admin/settings", label: "Settings", permission: "settings.view", group: "System" },
  { href: "/ops", label: "Operations", permission: "orders.view", group: "System" },
];

export const OPS_NAV: NavItem[] = [
  { href: "/ops", label: "Work dashboard", permission: "orders.view", group: "Operations" },
  { href: "/ops/queue", label: "Work queue", permission: "orders.view", group: "Operations" },
  { href: "/admin", label: "Admin", permission: "dashboard.view", group: "Operations" },
];

export const CUSTOMER_NAV: NavItem[] = [
  { href: "/customer", label: "Dashboard", group: "Account" },
  { href: "/customer/profile", label: "Profile", group: "Account" },
  { href: "/customer/businesses", label: "My businesses", group: "Account" },
  { href: "/customer/orders", label: "My orders", group: "Work" },
  { href: "/customer/documents", label: "Documents", group: "Work" },
  { href: "/customer/downloads", label: "Downloads", group: "Work" },
  { href: "/customer/queries", label: "Support", group: "Work" },
];

export function canSeeNav(item: NavItem, permissions: { code: string; scope?: string }[], roles: string[]) {
  if (!item.permission) return true;
  if (roles.includes("Super Admin")) return true;
  return permissions.some((permission) => permission.code === item.permission && (!item.allScopesOnly || permission.scope === "ALL"));
}

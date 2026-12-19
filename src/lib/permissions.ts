export const PERMISSION_MODULES = [
  "dashboard",
  "reports",
  "customers",
  "businesses",
  "services",
  "categories",
  "internal_cost",
  "selling_price",
  "coupons",
  "packages",
  "orders",
  "payments",
  "invoices",
  "refunds",
  "government_fees",
  "workflows",
  "forms",
  "documents",
  "applications",
  "tasks",
  "queries",
  "notifications",
  "employees",
  "roles",
  "cms",
  "audit",
  "settings",
  "media",
] as const;

export const PERMISSION_ACTIONS = [
  "view",
  "create",
  "edit",
  "delete",
  "assign",
  "approve",
  "publish",
  "export",
  "manage_settings",
  "view_sensitive",
  "view_internal_notes",
  "send_communication",
  "financial",
] as const;

export function permissionCode(moduleName: string, action: string) {
  return `${moduleName}.${action}`;
}

export function buildPermissionCatalogue() {
  const rows: { code: string; module: string; action: string; description: string }[] = [];
  for (const moduleName of PERMISSION_MODULES) {
    for (const action of PERMISSION_ACTIONS) {
      rows.push({
        code: permissionCode(moduleName, action),
        module: moduleName,
        action,
        description: `${action.replaceAll("_", " ")} ${moduleName.replaceAll("_", " ")}`,
      });
    }
  }
  return rows;
}

export const STARTER_ROLES: {
  name: string;
  description: string;
  isSystem?: boolean;
  grants: { module: string; actions: string[]; scope?: "OWN" | "ASSIGNED" | "DEPARTMENT" | "BRANCH" | "ALL" }[];
}[] = [
  {
    name: "Super Admin",
    description: "Full control of settings, roles, and every module.",
    isSystem: true,
    grants: PERMISSION_MODULES.map((moduleName) => ({
      module: moduleName,
      actions: [...PERMISSION_ACTIONS],
      scope: "ALL" as const,
    })),
  },
  {
    name: "Admin",
    description: "Day-to-day administration without last-Super-Admin protection changes.",
    grants: PERMISSION_MODULES.filter((moduleName) => moduleName !== "settings").map((moduleName) => ({
      module: moduleName,
      actions: ["view", "create", "edit", "assign", "approve", "publish", "export", "send_communication"],
      scope: "ALL" as const,
    })),
  },
  {
    name: "Sales Manager",
    description: "Catalogue, packages, customers, and orders across the team.",
    grants: [
      { module: "dashboard", actions: ["view"], scope: "ALL" },
      { module: "customers", actions: ["view", "edit"], scope: "ALL" },
      { module: "services", actions: ["view"], scope: "ALL" },
      { module: "selling_price", actions: ["view"], scope: "ALL" },
      { module: "packages", actions: ["view"], scope: "ALL" },
      { module: "orders", actions: ["view", "create", "edit"], scope: "ALL" },
      { module: "coupons", actions: ["view", "create", "edit"], scope: "ALL" },
    ],
  },
  {
    name: "Sales Executive",
    description: "Assigned sales records only.",
    grants: [
      { module: "dashboard", actions: ["view"], scope: "ASSIGNED" },
      { module: "customers", actions: ["view"], scope: "ASSIGNED" },
      { module: "orders", actions: ["view"], scope: "ASSIGNED" },
      { module: "services", actions: ["view"], scope: "ALL" },
      { module: "packages", actions: ["view"], scope: "ALL" },
    ],
  },
  {
    name: "Operations Manager",
    description: "Assign and review work across the department.",
    grants: [
      { module: "dashboard", actions: ["view"], scope: "DEPARTMENT" },
      { module: "orders", actions: ["view", "edit", "assign", "approve"], scope: "DEPARTMENT" },
      { module: "documents", actions: ["view", "approve", "edit"], scope: "DEPARTMENT" },
      { module: "tasks", actions: ["view", "create", "edit", "assign"], scope: "DEPARTMENT" },
      { module: "queries", actions: ["view", "edit", "assign", "send_communication"], scope: "DEPARTMENT" },
      { module: "applications", actions: ["view", "edit"], scope: "DEPARTMENT" },
      { module: "workflows", actions: ["view"], scope: "ALL" },
    ],
  },
  {
    name: "Service Executive",
    description: "Work on assigned orders only.",
    grants: [
      { module: "dashboard", actions: ["view"], scope: "ASSIGNED" },
      { module: "orders", actions: ["view", "edit"], scope: "ASSIGNED" },
      { module: "documents", actions: ["view", "edit"], scope: "ASSIGNED" },
      { module: "tasks", actions: ["view", "edit"], scope: "ASSIGNED" },
      { module: "queries", actions: ["view", "send_communication"], scope: "ASSIGNED" },
      { module: "applications", actions: ["view", "edit"], scope: "ASSIGNED" },
    ],
  },
  {
    name: "Reviewer",
    description: "Approve or reject documents and stage work.",
    grants: [
      { module: "orders", actions: ["view", "approve"], scope: "DEPARTMENT" },
      { module: "documents", actions: ["view", "approve"], scope: "DEPARTMENT" },
      { module: "forms", actions: ["view"], scope: "DEPARTMENT" },
    ],
  },
  {
    name: "Finance Manager",
    description: "Payments, invoices, refunds, and profitability.",
    grants: [
      { module: "dashboard", actions: ["view"], scope: "ALL" },
      { module: "payments", actions: ["view", "edit", "financial", "export"], scope: "ALL" },
      { module: "invoices", actions: ["view", "edit", "financial"], scope: "ALL" },
      { module: "refunds", actions: ["view", "financial", "approve"], scope: "ALL" },
      { module: "government_fees", actions: ["view", "edit"], scope: "ALL" },
      { module: "internal_cost", actions: ["view"], scope: "ALL" },
      { module: "reports", actions: ["view", "export"], scope: "ALL" },
      { module: "orders", actions: ["view"], scope: "ALL" },
    ],
  },
  {
    name: "Customer Support",
    description: "Handle customer queries and visible order progress.",
    grants: [
      { module: "customers", actions: ["view"], scope: "ALL" },
      { module: "orders", actions: ["view"], scope: "ALL" },
      { module: "queries", actions: ["view", "edit", "send_communication"], scope: "ALL" },
      { module: "documents", actions: ["view"], scope: "ASSIGNED" },
    ],
  },
];

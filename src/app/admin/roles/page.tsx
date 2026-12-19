"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/app/PageHeader";
import { SearchFilterBar } from "@/components/app/SearchFilterBar";
import { DataTable } from "@/components/app/DataTable";
import { Pagination } from "@/components/app/Pagination";
import { SideDrawer } from "@/components/app/SideDrawer";
import { FormField } from "@/components/app/FormField";
import { ConfirmationDialog } from "@/components/app/ConfirmationDialog";
import { PermissionMatrix, type GrantState, type PermissionRow } from "@/components/admin/PermissionMatrix";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { api } from "@/lib/client";
import { usePagedQuery } from "@/lib/use-paged-query";
import { can, useSessionUser } from "@/lib/session-client";

type GrantRow = { dataScope: string; permission: { code: string } };
type RoleRow = { id: string; name: string; description: string; isActive: boolean; permissions: GrantRow[]; users: { user: { id: string; name: string; email: string } }[] };

function grantsFrom(role: RoleRow | null, permissions: PermissionRow[]): GrantState {
  const next: GrantState = {};
  for (const permission of permissions) next[permission.code] = { enabled: false, dataScope: "ALL" };
  for (const row of role?.permissions || []) next[row.permission.code] = { enabled: true, dataScope: row.dataScope };
  return next;
}

export default function RolesPage() {
  const paging = usePagedQuery();
  const user = useSessionUser();
  const [rows, setRows] = useState<RoleRow[]>([]);
  const [permissions, setPermissions] = useState<PermissionRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<RoleRow | null>(null);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [active, setActive] = useState(true);
  const [grants, setGrants] = useState<GrantState>({});
  const [audit, setAudit] = useState<string[]>([]);
  const [confirmDup, setConfirmDup] = useState<RoleRow | null>(null);

  const query = useMemo(() => `${paging.params.toString()}&direction=asc`, [paging.params]);

  async function load() {
    setLoading(true);
    const data = await api<{ roles: RoleRow[]; permissions: PermissionRow[]; total: number }>(`/api/v1/admin/roles?${query}`);
    setRows(data.roles);
    setPermissions(data.permissions);
    setTotal(data.total);
    setLoading(false);
  }

  useEffect(() => { load().catch((error: Error) => { toast.error(error.message); setLoading(false); }); }, [query]);

  function openRole(role: RoleRow | null) {
    setEditing(role);
    setCreating(!role);
    setName(role?.name || "");
    setDescription(role?.description || "");
    setActive(role?.isActive ?? true);
    setGrants(grantsFrom(role, permissions));
    setAudit([]);
    if (role && can(user, "audit.view")) {
      api<{ logs: { action: string; createdAt: string }[] }>(`/api/v1/admin/audit?entityId=${role.id}&page=1&pageSize=20`)
        .then((data) => setAudit(data.logs.map((log) => `${new Date(log.createdAt).toLocaleString()} · ${log.action}`)))
        .catch(() => setAudit([]));
    }
  }

  async function save(duplicate = false) {
    await api("/api/v1/admin/roles", {
      method: "POST",
      body: JSON.stringify({
        id: duplicate ? undefined : editing?.id,
        name: duplicate ? `${name} copy` : name,
        description,
        isActive: duplicate ? true : active,
        grants: Object.entries(grants).filter(([, grant]) => grant.enabled).map(([code, grant]) => ({ code, dataScope: grant.dataScope })),
      }),
    });
    toast.success(duplicate ? "Role duplicated" : "Role saved");
    setEditing(null);
    setCreating(false);
    await load();
  }

  const open = Boolean(editing) || creating;
  const effective = Object.entries(grants).filter(([, grant]) => grant.enabled).map(([code, grant]) => `${code} (${grant.dataScope})`);

  return (
    <div className="space-y-4">
      <PageHeader title="Roles and permissions" description="Choose which records each role can view or change." actions={<Button onClick={() => openRole(null)}>Create role</Button>} />
      <SearchFilterBar query={paging.q} onQueryChange={(value) => { paging.setQ(value); paging.setPage(1); }} placeholder="Search roles" />
      <DataTable
        loading={loading}
        rows={rows}
        emptyTitle="No roles"
        columns={[
          { id: "name", header: "Role", sortValue: (row) => row.name, cell: (row) => row.name },
          { id: "grants", header: "Permissions", cell: (row) => row.permissions.length },
          { id: "users", header: "Users", cell: (row) => row.users.length },
          { id: "status", header: "Status", cell: (row) => row.isActive ? "Active" : "Inactive" },
          { id: "actions", header: "Actions", cell: (row) => (
            <span className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => openRole(row)}>Edit</Button>
              <Button size="sm" variant="ghost" onClick={() => setConfirmDup(row)}>Duplicate</Button>
            </span>
          ) },
        ]}
      />
      <Pagination page={paging.page} pageSize={paging.pageSize} total={total} onPageChange={paging.setPage} onPageSizeChange={(size) => { paging.setPageSize(size); paging.setPage(1); }} />
      <SideDrawer open={open} onOpenChange={(next) => { if (!next) { setEditing(null); setCreating(false); } }} title={editing ? `Edit ${editing.name}` : "Create role"}>
        <div className="space-y-4">
          <FormField label="Name"><Input value={name} onChange={(event) => setName(event.target.value)} /></FormField>
          <FormField label="Description"><Input value={description} onChange={(event) => setDescription(event.target.value)} /></FormField>
          {editing?.name === "Super Admin" ? <p className="text-sm text-muted-foreground">The Super Admin role cannot be deactivated.</p> : (
            <label className="flex items-center justify-between gap-3 text-sm"><span>Active</span><Switch checked={active} onCheckedChange={setActive} /></label>
          )}
          <PermissionMatrix permissions={permissions} grants={grants} onChange={setGrants} />
          <div>
            <p className="text-sm font-medium">Effective permissions</p>
            <p className="text-xs text-muted-foreground">{effective.length ? effective.join(", ") : "No permissions selected"}</p>
          </div>
          {editing ? (
            <div>
              <p className="text-sm font-medium">Assigned users</p>
              <p className="text-xs text-muted-foreground">{editing.users.map((row) => row.user.name).join(", ") || "No users"}</p>
            </div>
          ) : null}
          {audit.length ? <div className="space-y-1 text-xs text-muted-foreground">{audit.map((line) => <p key={line}>{line}</p>)}</div> : null}
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => save().catch((error: Error) => toast.error(error.message))}>Save role</Button>
            {editing ? <Button variant="outline" onClick={() => save(true).catch((error: Error) => toast.error(error.message))}>Duplicate role</Button> : null}
          </div>
        </div>
      </SideDrawer>
      <ConfirmationDialog open={Boolean(confirmDup)} onOpenChange={(next) => { if (!next) setConfirmDup(null); }} title="Duplicate this role?" description="A new role is created with the same grants and a copy suffix. The original role stays unchanged." confirmLabel="Duplicate" onConfirm={() => {
        if (!confirmDup) return;
        setName(confirmDup.name);
        setDescription(confirmDup.description);
        setGrants(grantsFrom(confirmDup, permissions));
        setEditing(confirmDup);
        void api("/api/v1/admin/roles", { method: "POST", body: JSON.stringify({ name: `${confirmDup.name} copy`, description: confirmDup.description, grants: confirmDup.permissions.map((row) => ({ code: row.permission.code, dataScope: row.dataScope })) }) })
          .then(() => { toast.success("Role duplicated"); setConfirmDup(null); return load(); })
          .catch((error: Error) => toast.error(error.message));
      }} />
    </div>
  );
}

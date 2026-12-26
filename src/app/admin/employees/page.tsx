"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/app/PageHeader";
import { SearchFilterBar } from "@/components/app/SearchFilterBar";
import { DataTable } from "@/components/app/DataTable";
import { Pagination } from "@/components/app/Pagination";
import { StatusBadge } from "@/components/app/StatusBadge";
import { SideDrawer } from "@/components/app/SideDrawer";
import { FormField } from "@/components/app/FormField";
import { PasswordField } from "@/components/app/PasswordField";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api } from "@/lib/client";
import { usePagedQuery } from "@/lib/use-paged-query";

type Staff = { id: string; name: string; email: string; status: string; departmentId?: string | null; department?: { name: string } | null; roles: { role: { id: string; name: string } }[] };
type Role = { id: string; name: string };
type Department = { id: string; name: string };

export default function EmployeesPage() {
  const paging = usePagedQuery();
  const [rows, setRows] = useState<Staff[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState("all");
  const [editing, setEditing] = useState<Staff | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [roleIds, setRoleIds] = useState<string[]>([]);
  const [staffStatus, setStaffStatus] = useState("ACTIVE");

  const query = useMemo(() => {
    const search = new URLSearchParams(paging.params);
    if (status !== "all") search.set("status", status);
    search.set("direction", "asc");
    return search.toString();
  }, [paging.params, status]);

  async function load() {
    setLoading(true);
    const data = await api<{ staff: Staff[]; roles: Role[]; departments: Department[]; total: number }>(`/api/v1/admin/employees?${query}`);
    setRows(data.staff);
    setRoles(data.roles);
    setDepartments(data.departments);
    setTotal(data.total);
    setLoading(false);
  }

  useEffect(() => { load().catch((error: Error) => { toast.error(error.message); setLoading(false); }); }, [query]);

  function open(person?: Staff) {
    setEditing(person || { id: "", name: "", email: "", status: "ACTIVE", roles: [] });
    setName(person?.name || "");
    setEmail(person?.email || "");
    setPassword("");
    setDepartmentId(person?.departmentId || "");
    setRoleIds(person?.roles.map((row) => row.role.id) || []);
    setStaffStatus(person?.status || "ACTIVE");
  }

  async function save() {
    await api("/api/v1/admin/employees", {
      method: "POST",
      body: JSON.stringify({
        id: editing?.id || undefined,
        name,
        email,
        password: password || undefined,
        departmentId: departmentId || undefined,
        roleIds,
        status: staffStatus,
      }),
    });
    toast.success("Employee saved");
    setEditing(null);
    await load();
  }

  return (
    <div className="space-y-4">
      <PageHeader title="Employees" description="Create staff accounts and assign existing roles." actions={<Button onClick={() => open()}>Add employee</Button>} />
      <SearchFilterBar query={paging.q} onQueryChange={(value) => { paging.setQ(value); paging.setPage(1); }} placeholder="Search employees">
        <Select value={status} onValueChange={(value) => { setStatus(value); paging.setPage(1); }}><SelectTrigger aria-label="Employee status"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All statuses</SelectItem><SelectItem value="ACTIVE">Active</SelectItem><SelectItem value="SUSPENDED">Suspended</SelectItem></SelectContent></Select>
      </SearchFilterBar>
      <DataTable
        loading={loading}
        rows={rows}
        emptyTitle="No employees"
        columns={[
          { id: "name", header: "Name", sortValue: (row) => row.name, cell: (row) => row.name },
          { id: "email", header: "Email", sortValue: (row) => row.email, cell: (row) => row.email },
          { id: "department", header: "Department", cell: (row) => row.department?.name || "—" },
          { id: "roles", header: "Roles", cell: (row) => row.roles.map((item) => item.role.name).join(", ") },
          { id: "status", header: "Status", sortValue: (row) => row.status, cell: (row) => <StatusBadge value={row.status} /> },
          { id: "actions", header: "Actions", cell: (row) => <Button size="sm" variant="outline" onClick={() => open(row)}>Edit</Button> },
        ]}
      />
      <Pagination page={paging.page} pageSize={paging.pageSize} total={total} onPageChange={paging.setPage} onPageSizeChange={(size) => { paging.setPageSize(size); paging.setPage(1); }} />
      <SideDrawer open={Boolean(editing)} onOpenChange={(openState) => { if (!openState) setEditing(null); }} title={editing?.id ? "Edit employee" : "Add employee"}>
        <div className="space-y-3">
          <FormField label="Name"><Input value={name} onChange={(event) => setName(event.target.value)} /></FormField>
          <FormField label="Email"><Input type="email" value={email} onChange={(event) => setEmail(event.target.value)} disabled={Boolean(editing?.id)} /></FormField>
          <FormField label="Temporary password" hint="Required for new employees. Leave blank to keep the current password on edit."><PasswordField id="employee-password" value={password} onChange={setPassword} /></FormField>
          <FormField label="Department">
            <Select value={departmentId || "none"} onValueChange={(value) => setDepartmentId(value === "none" ? "" : value)}>
              <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="none">No department</SelectItem>{departments.map((department) => <SelectItem key={department.id} value={department.id}>{department.name}</SelectItem>)}</SelectContent>
            </Select>
          </FormField>
          <FormField label="Status">
            <Select value={staffStatus} onValueChange={setStaffStatus}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="ACTIVE">Active</SelectItem><SelectItem value="SUSPENDED">Suspended</SelectItem></SelectContent></Select>
          </FormField>
          <div className="space-y-2">
            {roles.map((role) => (
              <label key={role.id} className="flex items-center gap-2 text-sm">
                <Checkbox checked={roleIds.includes(role.id)} onCheckedChange={(checked) => setRoleIds((current) => checked === true ? [...current, role.id] : current.filter((id) => id !== role.id))} />
                {role.name}
              </label>
            ))}
          </div>
          <Button onClick={() => save().catch((error: Error) => toast.error(error.message))}>Save employee</Button>
        </div>
      </SideDrawer>
    </div>
  );
}

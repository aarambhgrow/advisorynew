"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export type PermissionRow = { id: string; code: string; module: string; action: string };
export type GrantState = Record<string, { enabled: boolean; dataScope: string }>;

const scopes = ["ALL", "OWN", "ASSIGNED", "DEPARTMENT", "BRANCH"];

export function PermissionMatrix({
  permissions,
  grants,
  onChange,
}: {
  permissions: PermissionRow[];
  grants: GrantState;
  onChange: (next: GrantState) => void;
}) {
  const modules = [...new Set(permissions.map((permission) => permission.module))];
  return (
    <div className="space-y-4">
      {modules.map((module) => (
        <section key={module} className="rounded-xl border border-border bg-card p-3">
          <h3 className="mb-2 text-sm font-semibold capitalize">{module.replaceAll("_", " ")}</h3>
          <div className="space-y-2">
            {permissions.filter((permission) => permission.module === module).map((permission) => {
              const grant = grants[permission.code] || { enabled: false, dataScope: "ALL" };
              return (
                <div key={permission.id} className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <label className="flex items-center gap-2 text-sm">
                    <Checkbox checked={grant.enabled} onCheckedChange={(checked) => onChange({ ...grants, [permission.code]: { ...grant, enabled: checked === true } })} />
                    <span>{permission.action}</span>
                    <span className="text-xs text-muted-foreground">{permission.code}</span>
                  </label>
                  <Select value={grant.dataScope} onValueChange={(value) => onChange({ ...grants, [permission.code]: { ...grant, dataScope: value } })}>
                    <SelectTrigger size="sm" aria-label={`${permission.code} scope`} className="w-36"><SelectValue /></SelectTrigger>
                    <SelectContent>{scopes.map((scope) => <SelectItem key={scope} value={scope}>{scope}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}

"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/app/PageHeader";
import { SearchFilterBar } from "@/components/app/SearchFilterBar";
import { DataTable } from "@/components/app/DataTable";
import { Pagination } from "@/components/app/Pagination";
import { StatusBadge } from "@/components/app/StatusBadge";
import { FormBuilder, type FormFieldDraft } from "@/components/admin/FormBuilder";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/client";
import { usePagedQuery } from "@/lib/use-paged-query";

type FormRecord = { id: string; name: string; slug: string; status: string; fields: (FormFieldDraft & { optionsJson?: unknown })[] };

function toFields(form: FormRecord): FormFieldDraft[] {
  return form.fields.map((field) => ({
    fieldKey: field.fieldKey,
    label: field.label,
    fieldType: field.fieldType,
    required: field.required,
    options: Array.isArray(field.optionsJson) ? field.optionsJson.map(String) : field.options,
    conditionJson: field.conditionJson || null,
  }));
}

export default function FormsPage() {
  const paging = usePagedQuery();
  const [rows, setRows] = useState<FormRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<FormRecord | null>(null);
  const [creating, setCreating] = useState(false);
  const query = useMemo(() => `${paging.params.toString()}&direction=asc`, [paging.params]);

  async function load() {
    setLoading(true);
    const data = await api<{ forms: FormRecord[]; total: number }>(`/api/v1/admin/forms?${query}`);
    setRows(data.forms);
    setTotal(data.total);
    setLoading(false);
  }
  useEffect(() => { load().catch((error: Error) => { toast.error(error.message); setLoading(false); }); }, [query]);

  if (creating || editing) {
    return (
      <div className="space-y-4">
        <PageHeader title={editing ? editing.name : "New form"} actions={<Button variant="outline" onClick={() => { setCreating(false); setEditing(null); }}>Back to forms</Button>} />
        <FormBuilder formId={editing?.id} name={editing?.name || "New form"} slug={editing?.slug || `form-${Date.now()}`} fields={editing ? toFields(editing) : [{ fieldKey: "details", label: "Details", fieldType: "LONG_TEXT", required: true }]} onSaved={() => { setCreating(false); setEditing(null); void load(); }} />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader title="Forms" description="Build application forms and keep drafts separate from published versions." actions={<Button onClick={() => setCreating(true)}>New form</Button>} />
      <SearchFilterBar query={paging.q} onQueryChange={(value) => { paging.setQ(value); paging.setPage(1); }} placeholder="Search forms" />
      <DataTable
        loading={loading}
        rows={rows}
        emptyTitle="No forms"
        columns={[
          { id: "name", header: "Form", sortValue: (row) => row.name, cell: (row) => row.name },
          { id: "fields", header: "Fields", cell: (row) => row.fields.length },
          { id: "status", header: "Status", sortValue: (row) => row.status, cell: (row) => <StatusBadge value={row.status} /> },
          { id: "actions", header: "Actions", cell: (row) => <Button size="sm" variant="outline" onClick={() => setEditing(row)}>Edit</Button> },
        ]}
      />
      <Pagination page={paging.page} pageSize={paging.pageSize} total={total} onPageChange={paging.setPage} onPageSizeChange={(size) => { paging.setPageSize(size); paging.setPage(1); }} />
    </div>
  );
}

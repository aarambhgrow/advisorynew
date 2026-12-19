"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api } from "@/lib/client";

export type FormFieldDraft = {
  fieldKey: string;
  label: string;
  fieldType: string;
  required: boolean;
  options?: string[];
  conditionJson?: { fieldKey: string; equals?: string; notEquals?: string } | null;
};

const fieldTypes = ["TEXT", "LONG_TEXT", "NUMBER", "EMAIL", "MOBILE", "DATE", "DROPDOWN", "MULTI_SELECT", "RADIO", "CHECKBOX", "FILE", "ADDRESS", "REPEATABLE", "CONDITIONAL_SECTION"];

export function FormBuilder({
  formId,
  name,
  slug,
  fields: initial,
  onSaved,
}: {
  formId?: string;
  name: string;
  slug: string;
  fields: FormFieldDraft[];
  onSaved: () => void;
}) {
  const [title, setTitle] = useState(name);
  const [formSlug, setFormSlug] = useState(slug);
  const [fields, setFields] = useState(initial);
  const [selected, setSelected] = useState(0);
  const [preview, setPreview] = useState(false);
  const field = fields[selected];

  function move(from: number, to: number) {
    setFields((current) => {
      const next = [...current];
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item);
      return next;
    });
    setSelected(to);
  }

  async function save(status: "DRAFT" | "PUBLISHED") {
    await api("/api/v1/admin/forms", {
      method: "POST",
      body: JSON.stringify({
        id: formId,
        name: title,
        slug: formSlug,
        status,
        fields: fields.map((row) => ({ ...row, conditionJson: row.conditionJson?.fieldKey ? row.conditionJson : null })),
      }),
    });
    toast.success(status === "PUBLISHED" ? "Form published" : "Draft saved");
    onSaved();
  }

  return (
    <div className="space-y-3">
      <div className="grid gap-2 md:grid-cols-2">
        <Input value={title} onChange={(event) => setTitle(event.target.value)} aria-label="Form name" />
        <Input value={formSlug} onChange={(event) => setFormSlug(event.target.value)} aria-label="Form slug" />
      </div>
      <div className="grid gap-3 lg:grid-cols-[180px_minmax(0,1fr)_240px]">
        <div className="space-y-2 rounded-xl border border-border p-3">
          <p className="text-sm font-medium">Field types</p>
          {fieldTypes.map((type) => (
            <Button key={type} size="sm" variant="outline" className="w-full justify-start" onClick={() => { setFields((current) => [...current, { fieldKey: `field_${current.length + 1}`, label: type, fieldType: type, required: false }]); setSelected(fields.length); }}>{type}</Button>
          ))}
        </div>
        <div className="space-y-2 rounded-xl border border-border p-3">
          <p className="text-sm font-medium">Canvas</p>
          {fields.map((row, index) => (
            <button key={`${row.fieldKey}-${index}`} type="button" draggable onDragStart={(event) => event.dataTransfer.setData("text/plain", String(index))} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); move(Number(event.dataTransfer.getData("text/plain")), index); }} className={`block w-full rounded-lg border px-3 py-2 text-left text-sm ${selected === index ? "border-primary" : "border-border"}`} onClick={() => setSelected(index)}>
              {row.label} · {row.fieldType}{row.required ? " · required" : ""}
            </button>
          ))}
        </div>
        <div className="space-y-2 rounded-xl border border-border p-3">
          <p className="text-sm font-medium">Properties</p>
          {field ? (
            <>
              <Input value={field.fieldKey} onChange={(event) => setFields((current) => current.map((row, index) => index === selected ? { ...row, fieldKey: event.target.value } : row))} />
              <Input value={field.label} onChange={(event) => setFields((current) => current.map((row, index) => index === selected ? { ...row, label: event.target.value } : row))} />
              <Select value={field.fieldType} onValueChange={(value) => setFields((current) => current.map((row, index) => index === selected ? { ...row, fieldType: value } : row))}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>{fieldTypes.map((type) => <SelectItem key={type} value={type}>{type}</SelectItem>)}</SelectContent>
              </Select>
              <label className="flex items-center justify-between text-sm"><span>Required</span><Switch checked={field.required} onCheckedChange={(checked) => setFields((current) => current.map((row, index) => index === selected ? { ...row, required: checked } : row))} /></label>
              <Input value={(field.options || []).join(",")} onChange={(event) => setFields((current) => current.map((row, index) => index === selected ? { ...row, options: event.target.value.split(",").map((item) => item.trim()).filter(Boolean) } : row))} placeholder="Options" />
              <Input value={field.conditionJson?.fieldKey || ""} onChange={(event) => setFields((current) => current.map((row, index) => index === selected ? { ...row, conditionJson: { fieldKey: event.target.value, equals: row.conditionJson?.equals } } : row))} placeholder="Show when field" />
              <Input value={field.conditionJson?.equals || ""} onChange={(event) => setFields((current) => current.map((row, index) => index === selected ? { ...row, conditionJson: { fieldKey: row.conditionJson?.fieldKey || "", equals: event.target.value } } : row))} placeholder="Equals" />
            </>
          ) : <p className="text-sm text-muted-foreground">Select a field.</p>}
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => save("DRAFT").catch((error: Error) => toast.error(error.message))}>Save Draft</Button>
        <Button onClick={() => save("PUBLISHED").catch((error: Error) => toast.error(error.message))}>Publish Form</Button>
        <Button variant="ghost" onClick={() => setPreview((current) => !current)}>{preview ? "Hide preview" : "Preview"}</Button>
      </div>
      {preview ? (
        <div className="rounded-xl border border-border p-4">
          <p className="mb-2 text-sm font-medium">Preview</p>
          {fields.map((row) => <p key={row.fieldKey} className="text-sm">{row.label}{row.required ? " *" : ""} · {row.fieldType}</p>)}
        </div>
      ) : null}
    </div>
  );
}

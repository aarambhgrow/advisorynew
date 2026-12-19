"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/app/PageHeader";
import { StatusBadge } from "@/components/app/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { api } from "@/lib/client";

type Template = { id: string; eventKey: string; channel: string; subject: string; body: string; isActive: boolean };
type InboxRow = { id: string; eventKey: string; subject?: string | null; body: string; status: string; createdAt: string; unread: boolean; error?: string | null };

const filters = ["All", "Unread", "Orders", "Documents", "Queries", "System Alerts"] as const;

function matchesFilter(row: InboxRow, filter: (typeof filters)[number]) {
  if (filter === "All") return true;
  if (filter === "Unread") return row.unread;
  if (filter === "Orders") return row.eventKey.includes("order") || row.eventKey.includes("payment") || row.eventKey.includes("acknowledgement");
  if (filter === "Documents") return row.eventKey.includes("document");
  if (filter === "Queries") return row.eventKey.includes("query");
  return !row.eventKey.includes("order") && !row.eventKey.includes("document") && !row.eventKey.includes("query");
}

export default function NotificationsPage() {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [inbox, setInbox] = useState<InboxRow[]>([]);
  const [filter, setFilter] = useState<(typeof filters)[number]>("All");
  const [selected, setSelected] = useState<Template | null>(null);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [active, setActive] = useState(true);

  async function load() {
    const data = await api<{ templates: Template[]; notifications: InboxRow[] }>("/api/v1/admin/notifications?view=inbox");
    setTemplates(data.templates);
    setInbox(data.notifications || []);
    await api("/api/v1/admin/notifications", { method: "POST", body: JSON.stringify({ action: "seen" }) }).catch(() => undefined);
  }
  useEffect(() => { load().catch((error: Error) => toast.error(error.message)); }, []);

  function openTemplate(template: Template) {
    setSelected(template);
    setSubject(template.subject);
    setBody(template.body);
    setActive(template.isActive);
  }

  return (
    <div className="space-y-4">
      <PageHeader title="Notifications" description="Inbox rows come from existing notification records. Template delivery follows the enable switch." />
      <div className="flex flex-wrap gap-2">{filters.map((item) => <Button key={item} size="sm" variant={filter === item ? "default" : "outline"} onClick={() => setFilter(item)}>{item}</Button>)}</div>
      <div className="space-y-2">
        {inbox.filter((row) => matchesFilter(row, filter)).map((row) => (
          <div key={row.id} className="rounded-xl border border-border bg-card p-3 text-sm">
            <div className="flex flex-wrap items-center gap-2"><p className="font-medium">{row.subject || row.eventKey}</p>{row.unread ? <StatusBadge value="PENDING" /> : null}<StatusBadge value={row.status} /></div>
            <p className="text-muted-foreground">{row.body}</p>
            {row.error ? <p className="text-xs">{row.error}</p> : null}
          </div>
        ))}
      </div>
      <h2 className="font-semibold">Templates</h2>
      <div className="grid gap-3 lg:grid-cols-[240px_minmax(0,1fr)]">
        <div className="space-y-2">
          {templates.map((template) => (
            <button key={template.id} type="button" className="block w-full rounded-lg border border-border p-2 text-left text-sm" onClick={() => openTemplate(template)}>
              {template.eventKey} · {template.channel} · {template.isActive ? "On" : "Off"}
            </button>
          ))}
        </div>
        {selected ? (
          <div className="space-y-3 rounded-xl border border-border p-4">
            <p className="text-sm text-muted-foreground">{selected.eventKey} · {selected.channel}</p>
            <Input value={subject} onChange={(event) => setSubject(event.target.value)} aria-label="Template subject" />
            <Textarea value={body} onChange={(event) => setBody(event.target.value)} aria-label="Template body" />
            <p className="text-xs text-muted-foreground">Variables: customer_name, order_id, service_name, current_stage, acknowledgement_number, assigned_team, portal_link</p>
            <div className="rounded-lg border border-border p-3 text-sm"><p className="font-medium">Preview</p><p>{subject}</p><p>{body}</p></div>
            <label className="flex items-center justify-between text-sm"><span>Enabled</span><Switch checked={active} onCheckedChange={setActive} /></label>
            <div className="flex gap-2">
              <Button onClick={() => api("/api/v1/admin/notifications", { method: "POST", body: JSON.stringify({ id: selected.id, subject, body, isActive: active }) }).then(() => { toast.success("Template saved"); return load(); }).catch((error: Error) => toast.error(error.message))}>Save template</Button>
              <Button variant="outline" onClick={() => api<{ status: string; error?: string | null }>("/api/v1/admin/notifications", { method: "POST", body: JSON.stringify({ action: "test", id: selected.id }) }).then((data) => toast.message(`Test status: ${data.status}${data.error ? ` · ${data.error}` : ""}`)).catch((error: Error) => toast.error(error.message))}>Test send</Button>
            </div>
          </div>
        ) : <p className="text-sm text-muted-foreground">Select a template to edit channel, preview, and delivery.</p>}
      </div>
    </div>
  );
}

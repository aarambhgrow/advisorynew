"use client";
import { MessageSquarePlus } from "lucide-react";

import { FormEvent, useEffect, useState } from "react";
import { PageHeader } from "@/components/app/PageHeader";
import { EmptyState } from "@/components/app/EmptyState";
import { QueryThread } from "@/components/app/QueryThread";
import { StatusBadge } from "@/components/app/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/client";

type Ticket = {
  id: string;
  ticketNumber: string;
  subject: string;
  status: string;
  description: string;
  messages: { id: string; body: string; assetId?: string | null; author?: { name: string } }[];
};

export default function QueriesPage() {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [selected, setSelected] = useState<Ticket | null>(null);
  const [message, setMessage] = useState("");

  async function load() {
    const data = await api<{ tickets: Ticket[] }>("/api/v1/queries");
    setTickets(data.tickets);
    setSelected(current => data.tickets.find(ticket => ticket.id === current?.id) || null);
  }
  useEffect(() => { load().catch((error: Error) => setMessage(error.message)); }, []);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const target = event.currentTarget;
    const form = new FormData(target);
    await api("/api/v1/queries", { method: "POST", body: JSON.stringify({ subject: form.get("subject"), description: form.get("description"), category: "GENERAL" }) });
    target.reset();
    await load();
  }

  return (
    <div>
      <PageHeader title="Support" description="Ask a question or check replies to your tickets." />
      {message ? <p className="mt-2 text-sm">{message}</p> : null}
      <div className="portal-columns">
      <form className="customer-form" onSubmit={event => { void onSubmit(event).catch(err => setMessage(err.message)); }}>
        <h2><MessageSquarePlus size={21}/>New query</h2>
        <label>Subject<Input name="subject" required placeholder="Subject" /></label>
        <label>Message<Textarea name="description" required placeholder="How can we help?" /></label>
        <Button>Raise query</Button>
      </form>
      <div className="portal-list space-y-3">
        <h2>Your tickets <span className="portal-count">{tickets.length}</span></h2>
        {tickets.length === 0 ? <EmptyState title="No support tickets yet" /> : tickets.map((ticket) => (
          <button aria-pressed={selected?.id === ticket.id} key={ticket.id} className="block w-full rounded-xl border border-border bg-card p-4 text-left" onClick={() => setSelected(ticket)}>
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-semibold">{ticket.ticketNumber} · {ticket.subject}</p>
              <StatusBadge value={ticket.status} />
            </div>
          </button>
        ))}
      </div>
      </div>
      {selected ? (
        <div className="mt-6 rounded-xl border border-border bg-card p-4">
          <p className="font-semibold">{selected.subject}</p>
          <p className="mt-2 text-sm">{selected.description}</p>
          <div className="mt-4">
            <QueryThread messages={selected.messages.map((item) => ({ id: item.id, body: item.body, author: item.author?.name }))} />
          </div>
          {selected.messages.filter((item) => item.assetId).map((item) => (
            <Button key={item.id} variant="link" onClick={async () => {
              const signed = await api<{ url: string }>(`/api/v1/media/${item.assetId}/token`);
              window.location.href = signed.url;
            }}>Download attachment</Button>
          ))}
          <form className="mt-4 space-y-2" onSubmit={async (event) => {
            event.preventDefault();
            const target = event.currentTarget;
            const form = new FormData(target);
            await api(`/api/v1/queries/${selected.id}`, { method: "POST", body: JSON.stringify({ message: form.get("message") }) });
            target.reset();
            await load();
          }}>
            <label>Add a reply<Textarea name="message" required placeholder="Add a reply" /></label>
            <Button size="sm">Send reply</Button>
          </form>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={async () => { await api(`/api/v1/queries/${selected.id}`, { method: "POST", body: JSON.stringify({ status: "RESOLVED" }) }); await load(); }}>Mark resolved</Button>
            <Button size="sm" variant="outline" onClick={async () => { await api(`/api/v1/queries/${selected.id}`, { method: "POST", body: JSON.stringify({ status: "CLOSED" }) }); await load(); }}>Close query</Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

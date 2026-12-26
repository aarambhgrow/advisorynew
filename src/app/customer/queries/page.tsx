"use client";

import { useEffect, useRef, useState } from "react";
import { Check, CircleCheck, Inbox, Paperclip, Plus, Send, Ticket, X } from "lucide-react";
import { PageHeader } from "@/components/app/PageHeader";
import { LoadingSkeleton } from "@/components/app/LoadingSkeleton";
import { StatusBadge } from "@/components/app/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api } from "@/lib/client";
import { ChatIcon, DashboardChat } from "../DashboardChat";

type TicketMessage = {
  id: string;
  authorId: string;
  body: string;
  createdAt: string;
  assetId?: string | null;
};

type SupportTicket = {
  id: string;
  customerId: string;
  ticketNumber: string;
  subject: string;
  status: string;
  description: string;
  createdAt: string;
  messages: TicketMessage[];
};

type InboxData = { tickets: SupportTicket[]; chatStatus: "disabled" | "unavailable" | "ready" };
const endpoint = "/api/v1/queries";

function TicketHistory({ ticket, onDownload }: { ticket: SupportTicket; onDownload: (id: string) => void }) {
  const history = useRef<HTMLDivElement>(null);
  const first = ticket.messages[0];
  const messages = first?.body === ticket.description || !ticket.description
    ? ticket.messages
    : [{ id: "description", authorId: ticket.customerId, body: ticket.description, createdAt: ticket.createdAt, assetId: null }, ...ticket.messages];

  useEffect(() => {
    if (history.current) history.current.scrollTop = history.current.scrollHeight;
  }, [ticket.id, messages.length]);

  return (
    <div ref={history} role="log" aria-label="Ticket conversation" className="ticket-history">
      {messages.map(message => {
        const mine = message.authorId === ticket.customerId;
        const date = new Date(message.createdAt);
        return (
          <div key={message.id} className={mine ? "ticket-bubble mine" : "ticket-bubble"}>
            <div className="mb-1 flex flex-wrap items-center gap-x-3 text-xs">
              <strong>{mine ? "You" : "Support team"}</strong>
              <time dateTime={message.createdAt} className="text-slate-600">
                {date.toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
              </time>
            </div>
            <p className="whitespace-pre-wrap">{message.body}</p>
            {message.assetId && (
              <button type="button" className="mt-2 flex items-center gap-1 font-medium text-primary underline" onClick={() => onDownload(message.assetId!)}>
                <Paperclip size={14} /> Download attachment
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}

export default function QueriesPage() {
  const [data, setData] = useState<InboxData | null>(null);
  const [tab, setTab] = useState("tickets");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const detail = useRef<HTMLDivElement>(null);
  const selected = data?.tickets.find(ticket => ticket.id === selectedId);
  const reply = selected ? drafts[selected.id] || "" : "";

  useEffect(() => {
    const controller = new AbortController();
    api<InboxData>(endpoint, { signal: controller.signal }).then(result => {
      setData(result);
      setSelectedId(result.tickets[0]?.id ?? null);
    }).catch(err => { if (!controller.signal.aborted) setError(err.message); });
    return () => controller.abort();
  }, []);

  function select(id: string | null) {
    setSelectedId(id);
    setError("");
    requestAnimationFrame(() => detail.current?.focus());
  }

  async function save(status?: string) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const body = selected ? (status ? { status } : { message: reply.trim() }) : { subject: subject.trim(), description: description.trim(), category: "GENERAL" };
      const { ticket } = await api<{ ticket: SupportTicket }>(selected ? endpoint + "/" + selected.id : endpoint, {
        method: "POST", body: JSON.stringify(body),
      });
      if (selected) {
        if (!status) setDrafts(current => ({ ...current, [selected.id]: "" }));
      } else {
        setSubject("");
        setDescription("");
      }
      const saved = { ...ticket, messages: [...(ticket.messages ?? [])].sort((a, b) => a.createdAt.localeCompare(b.createdAt)) };
      setData(current => current && { ...current, tickets: [saved, ...current.tickets.filter(item => item.id !== ticket.id)] });
      select(ticket.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save your ticket.");
    } finally {
      setBusy(false);
    }
  }

  async function download(id: string) {
    try {
      const { url } = await api<{ url: string }>("/api/v1/media/" + id + "/token");
      window.location.href = url;
    } catch {
      setError("Could not download the attachment. Please try again.");
    }
  }

  if (!data) return error ? <p role="alert">{error}</p> : <LoadingSkeleton rows={3} />;
  const { tickets, chatStatus } = data;
  const finished = selected?.status === "CLOSED" || selected?.status === "RESOLVED";

  return (
    <div className="support-centre">
      <PageHeader title="Support" description={chatStatus === "disabled" ? "Ask a question or follow up on a ticket." : "Track your tickets or chat with our team on WhatsApp."} />
      <Tabs value={tab} onValueChange={setTab} className="mt-5 gap-5">
        {chatStatus !== "disabled" && (
          <TabsList aria-label="Contact options" variant="line" className="support-tabs">
            <TabsTrigger value="tickets"><Ticket /> Support tickets</TabsTrigger>
            <TabsTrigger value="chat"><ChatIcon /> WhatsApp chat</TabsTrigger>
          </TabsList>
        )}
        <TabsContent value="tickets">
          <div className="support-inbox">
            <aside>
              <div className="flex flex-wrap items-center justify-between gap-2 p-4">
                <h2>Your tickets <span className="portal-count">{tickets.length}</span></h2>
                {tickets.length > 0 && <Button size="sm" disabled={busy} onClick={() => select(null)}><Plus /> New ticket</Button>}
              </div>
              {tickets.length === 0 ? (
                <div className="ticket-empty">
                  <Inbox aria-hidden="true" />
                  <strong>No tickets yet</strong>
                  <p>Once you send a question, you’ll find your ticket and replies here.</p>
                </div>
              ) : (
                <div className="ticket-list">
                  {tickets.map(ticket => (
                    <button key={ticket.id} disabled={busy} aria-pressed={selectedId === ticket.id} onClick={() => select(ticket.id)}>
                      <span className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                        {ticket.ticketNumber}<StatusBadge value={ticket.status} />
                      </span>
                      <strong className="mt-2 block">{ticket.subject}</strong>
                      <span className="mt-1 block truncate text-muted-foreground">{ticket.messages.at(-1)?.body || ticket.description}</span>
                    </button>
                  ))}
                </div>
              )}
            </aside>
            <div ref={detail} tabIndex={-1} className="ticket-detail">
              {error && <p role="alert" className="p-4 text-destructive">{error}</p>}
              {!selected ? (
                <form className="grid gap-5 p-5 sm:p-6" onSubmit={event => { event.preventDefault(); void save(); }}>
                  <h2>New support ticket</h2>
                  <label>Subject
                    <Input required minLength={3} maxLength={191} placeholder="What do you need help with?" value={subject} onChange={event => setSubject(event.target.value)} />
                  </label>
                  <label>Message
                    <Textarea required minLength={5} className="min-h-36" placeholder="Tell us what happened. Include your order number if you have one." value={description} onChange={event => setDescription(event.target.value)} />
                  </label>
                  <Button className="justify-self-end" disabled={busy || subject.trim().length < 3 || description.trim().length < 5}>
                    <Send /> {busy ? "Sending…" : "Submit ticket"}
                  </Button>
                </form>
              ) : (
                <>
                  <div className="border-b p-5">
                    <div className="mb-2 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                      {selected.ticketNumber}<StatusBadge value={selected.status} />
                    </div>
                    <h2>{selected.subject}</h2>
                  </div>
                  <TicketHistory ticket={selected} onDownload={download} />
                  <div className="space-y-3 border-t p-4">
                    {finished ? (
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <span className="flex items-center gap-2"><Check size={16} /> Ticket {selected.status.toLowerCase()}</span>
                        <Button variant="outline" disabled={busy} onClick={() => void save("OPEN")}>Reopen ticket</Button>
                      </div>
                    ) : (
                      <form className="flex items-end gap-2" onSubmit={event => { event.preventDefault(); void save(); }}>
                        <Textarea aria-label="Add a reply" placeholder="Write a reply…" rows={1} className="min-h-11" readOnly={busy}
                          value={reply} onChange={event => setDrafts({ ...drafts, [selected.id]: event.target.value })} />
                        <Button className="size-11 rounded-full" aria-label="Send reply" disabled={busy || !reply.trim()}><Send /></Button>
                      </form>
                    )}
                    <div className="flex flex-wrap justify-end gap-2">
                      {!finished && <Button disabled={busy} size="sm" variant="ghost" onClick={() => void save("RESOLVED")}><CircleCheck /> Mark resolved</Button>}
                      {selected.status !== "CLOSED" && <Button disabled={busy} size="sm" variant="ghost" onClick={() => void save("CLOSED")}><X /> Close ticket</Button>}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </TabsContent>
        {chatStatus !== "disabled" && (
          <TabsContent value="chat" forceMount className="data-[state=inactive]:hidden">
            <DashboardChat ready={chatStatus === "ready"} inline={{ active: tab === "chat", openTickets: () => setTab("tickets") }} />
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, ChevronRight, Headset, LoaderCircle, MessageCircleMore, Phone, Send, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Sheet, SheetClose, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetTrigger } from "@/components/ui/sheet";
import { api } from "@/lib/client";

type Message = { id: string; body: string; fromTeam: boolean; createdAt: string };
const path = "/api/v1/customer/chat";

export function ChatIcon() {
  return (
    <svg viewBox="0 0 32 32" fill="none" aria-hidden="true" className="size-7">
      <path d="M5 23a13 13 0 1 1 5 4.5L3 29l2-6Z" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" />
      <Phone x="9" y="9" width="14" height="14" fill="currentColor" />
    </svg>
  );
}

const starters = [
  ["Order update", "Hi, could you help me check the status of my order?"],
  ["Documents", "Hi, which documents do I need to submit?"],
  ["Choosing a service", "Hi, could you help me choose a service?"],
];

type ChatProps = {
  ready: boolean;
  inline?: { active: boolean; openTickets: () => void };
};

export function DashboardChat({ ready, inline }: ChatProps) {
  const [sheetOpen, setOpen] = useState(false);
  const open = inline?.active ?? sheetOpen;
  const [messages, setMessages] = useState<Message[] | null>(null);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [warning, setWarning] = useState("");
  const [error, setError] = useState("");
  const input = useRef<HTMLTextAreaElement>(null);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open || busy || !ready) return;
    const controller = new AbortController();
    async function load() {
      if (document.hidden) return;
      try {
        const result = await api<{ messages: Message[]; delayed: boolean }>(path, { signal: controller.signal });
        if (controller.signal.aborted) return;
        setMessages(result.messages);
        setWarning(result.delayed ? "Replies may be delayed. Reconnecting…" : "");
      } catch {
        if (!controller.signal.aborted) setWarning("Unable to refresh chat. Retrying…");
      }
    }
    void load();
    const timer = setInterval(load, 10000);
    return () => { controller.abort(); clearInterval(timer); };
  }, [open, busy, ready]);

  const latest = messages?.at(-1)?.id;
  useEffect(() => {
    const history = end.current?.parentElement;
    if (open && history) history.scrollTop = history.scrollHeight;
  }, [open, latest]);

  async function send() {
    if (!draft.trim() || busy || !ready) return;
    setBusy(true);
    setError("");
    try {
      const result = await api<{ message: Message }>(path, { method: "POST", body: JSON.stringify({ message: draft.trim() }) });
      setMessages(previous => [...(previous || []), result.message]);
      setDraft("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to send.");
    } finally {
      setBusy(false);
    }
  }

  const content = !ready ? (
    <div className="overflow-auto px-6 py-8 text-center">
      <Headset className="mx-auto mb-4 size-14 rounded-full bg-emerald-100 p-3 text-emerald-800" />
      <h3 className="text-lg font-bold text-primary">Chat is temporarily unavailable</h3>
      <p className="mx-auto mt-2 max-w-72 leading-relaxed text-slate-600">Send a question through Support. You can follow the conversation in your dashboard.</p>
      {inline ? (
        <Button className="mt-6" onClick={inline.openTickets}>Open support tickets <ArrowRight /></Button>
      ) : (
        <Button asChild className="mt-6 h-11 w-full rounded-xl">
          <Link href="/customer/queries">Open support <ArrowRight /></Link>
        </Button>
      )}
    </div>
  ) : (
    <>
      <div role="log" aria-label="Chat history" className="chat-history">
        {!messages && !warning && <p className="my-auto text-center text-slate-600">Loading messages…</p>}
        {messages?.length === 0 && (
          <div className="my-auto py-6 text-center">
            <MessageCircleMore className="mx-auto mb-4 size-14 rounded-full bg-white p-3 text-emerald-800 shadow-sm" />
            <h3 className="text-xl font-bold text-primary">How can we help?</h3>
            <p className="mt-2 text-slate-600">Choose a topic or write your own message.</p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              {starters.map(([label, text]) => (
                <button key={label} type="button" className="rounded-full border border-emerald-200 bg-white px-4 py-2 font-medium text-emerald-900 hover:bg-emerald-50"
                  onClick={() => { setDraft(text); input.current?.focus(); }}>
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}
        {messages?.map((message, index) => {
          const date = new Date(message.createdAt);
          const showDate = !index || new Date(messages[index - 1].createdAt).toDateString() !== date.toDateString();
          return (
            <div key={message.id}>
              {showDate && <p className="mx-auto my-3 w-fit rounded-full bg-white px-3 py-1 text-xs text-slate-600 shadow-sm">{date.toLocaleDateString(undefined, { dateStyle: "medium" })}</p>}
              <div className={`w-fit max-w-[88%] rounded-2xl px-3.5 py-2.5 text-slate-900 shadow-sm ${message.fromTeam ? "rounded-tl-sm bg-white" : "ml-auto rounded-tr-sm bg-[#d5f7de]"}`}>
                <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{message.body}</p>
                <p className="mt-1 text-right text-[11px] text-slate-600">{message.fromTeam ? "Team" : "You"} · <time dateTime={message.createdAt}>{date.toLocaleTimeString(undefined, { timeStyle: "short" })}</time></p>
              </div>
            </div>
          );
        })}
        <div ref={end} />
      </div>
      <form className="chat-composer" onSubmit={event => { event.preventDefault(); void send(); }}>
        {warning && <p role="status" className="mb-2 text-amber-900">{warning}</p>}
        {error && <p role="alert" className="mb-2 text-destructive">{error}</p>}
        <div className="flex items-end gap-2">
          <Textarea ref={input} rows={1} className="max-h-32 min-h-11 resize-none rounded-3xl bg-slate-50 px-4 py-3 focus-visible:border-emerald-600 focus-visible:ring-emerald-100"
            aria-label="Message" placeholder="Write a message…" value={draft} readOnly={busy} maxLength={1500}
            onChange={event => setDraft(event.target.value)} />
          <Button disabled={busy || !draft.trim()} aria-label={busy ? "Sending" : "Send message"} className="size-11 rounded-full bg-[#087767] text-white hover:bg-[#075e54]" type="submit">
            {busy ? <LoaderCircle className="size-5 animate-spin" /> : <Send className="size-5" />}
          </Button>
        </div>
      </form>
    </>
  );

  if (inline) {
    return (
      <section className="support-chat">
        <div className="flex items-center gap-3 bg-[#075e54] px-5 py-4 text-white">
          <ChatIcon />
          <div>
            <p className="font-semibold">AarambhGrow</p>
            <p className="text-xs text-emerald-50">WhatsApp support</p>
          </div>
        </div>
        {content}
      </section>
    );
  }

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <button className="help-action whatsapp-action" type="button">
          <span className="help-icon"><ChatIcon /></span>
          <span>
            <strong>WhatsApp chat</strong>
            <span>{ready ? "Message our team here" : "Chat unavailable · View options"}</span>
          </span>
          <ChevronRight aria-hidden="true" />
        </button>
      </SheetTrigger>
      <SheetContent showCloseButton={false} className="customer-chat">
        <SheetHeader className="flex-row items-center gap-3 bg-[#075e54] p-5 text-white">
          <span className="grid size-11 shrink-0 place-items-center rounded-full bg-white/15"><ChatIcon /></span>
          <div className="min-w-0 flex-1">
            <SheetTitle className="text-base font-semibold text-white">AarambhGrow</SheetTitle>
            <SheetDescription className="text-sm text-emerald-50">WhatsApp support</SheetDescription>
          </div>
          <SheetClose asChild>
            <Button size="icon-lg" variant="ghost" className="rounded-full text-white hover:bg-white/15 hover:text-white" aria-label="Close chat">
              <X className="size-5" />
            </Button>
          </SheetClose>
        </SheetHeader>
        {content}
      </SheetContent>
    </Sheet>
  );
}

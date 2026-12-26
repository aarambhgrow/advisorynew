import { z } from "zod";

const accountResponse = z.object({
  data: z.object({
    account: z.object({ id: z.string().min(1), name: z.string() }),
    key: z.object({ scopes: z.array(z.string()) }),
  }),
});

export async function checkWhatsAppAccount(token: string) {
  if (!token.trim()) throw new Error("WhatsApp token is not configured");
  const response = await fetch("https://wa.aarambhgrow.tech/api/v1/me", {
    headers: { Authorization: `Bearer ${token.trim()}` },
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(8000),
  }).catch(() => {
    throw new Error("Could not reach the WhatsApp service");
  });
  if (response.status === 401 || response.status === 403) {
    throw new Error("WhatsApp rejected the API token");
  }
  if (!response.ok) throw new Error("WhatsApp account check failed");
  const result = accountResponse.safeParse(await response.json().catch(() => null));
  if (!result.success) throw new Error("Invalid WhatsApp account response");
  return result.data.data;
}

export async function sendTeamMessage(token: string, to: string, code: string, message: string) {
  const response = await fetch("https://wa.aarambhgrow.tech/api/v1/messages", {
    method: "POST",
    headers: { Authorization: `Bearer ${token.trim()}`, "Content-Type": "application/json" },
    redirect: "error",
    signal: AbortSignal.timeout(12000),
    body: JSON.stringify({
      to,
      type: "text",
      content_text: `Dashboard chat • Reply with #${code} followed by your message.\n\nClient:\n${message}`,
    }),
  });
  if (!response.ok) throw new Error("WhatsApp did not accept the message");
}

const history = z.object({
  data: z.union([z.array(z.unknown()), z.object({ messages: z.array(z.unknown()) })]),
});

export async function readTeamReplies(token: string, conversation: string) {
  const response = await fetch(`https://wa.aarambhgrow.tech/api/v1/conversations/${encodeURIComponent(conversation)}/messages?limit=50`, {
    headers: { Authorization: `Bearer ${token.trim()}` },
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error("Cannot read team conversation");
  const { data } = history.parse(await response.json());
  const rows = Array.isArray(data) ? data : data.messages;
  return rows.flatMap((row) => {
    const item = z.object({
      id: z.string().min(1).max(191),
      direction: z.string(),
      content_text: z.string().nullable().optional(),
      created_at: z.string().optional(),
    }).parse(row);
    if (!["inbound", "incoming"].includes(item.direction.toLowerCase())) return [];
    const match = item.content_text?.trim().match(/^#([A-F0-9]{10})\s+([\s\S]+)$/i);
    if (!match) return [];
    const date = Date.parse(item.created_at ?? "");
    return [{ code: match[1].toUpperCase(), providerId: item.id, body: match[2].trim(),
      createdAt: Number.isFinite(date) ? new Date(date) : undefined }];
  });
}

export async function findTeamConversation(token: string, phone: string) {
  let cursor = "";
  const pageSchema = z.object({
    data: z.array(z.object({
      id: z.string().regex(/^[a-zA-Z0-9_-]{1,128}$/),
      contact: z.object({ phone: z.string().nullish() }).nullish(),
    })),
    meta: z.object({ next_cursor: z.string().nullish() }),
  });
  const signal = AbortSignal.timeout(15000);
  // The API ignores phone filters. Match the complete international number locally.
  for (let page = 0; page < 10; page++) {
    const params = new URLSearchParams({ limit: "50" });
    if (cursor) params.set("cursor", cursor);
    const response = await fetch("https://wa.aarambhgrow.tech/api/v1/conversations?" + params, {
      headers: { Authorization: `Bearer ${token.trim()}` },
      cache: "no-store", redirect: "error", signal,
    });
    if (!response.ok) throw new Error("Cannot list WhatsApp conversations");
    const { data, meta } = pageSchema.parse(await response.json());
    const team = data.find(row => row.contact?.phone?.replace(/\D/g, "") === phone);
    if (team) return team.id;
    if (!meta.next_cursor) break;
    cursor = meta.next_cursor;
  }
  return null;
}

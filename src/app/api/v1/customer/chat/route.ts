import { randomBytes } from "node:crypto";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { assertCsrf, handleRouteError, jsonError, jsonOk, requireCustomer } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { chatConfig, syncTeamReplies } from "@/lib/dashboard-chat";
import { sendTeamMessage } from "@/lib/whatsapp";

const fields = { id: true, fromTeam: true, body: true, createdAt: true };

export async function GET() {
  try {
    const user = await requireCustomer();
    const config = await chatConfig();
    if (!config) return jsonError("Chat is currently unavailable", 503);
    let delayed = false;
    await syncTeamReplies(config).catch(() => { delayed = true; });
    const messages = await prisma.dashboardChatMessage.findMany({
      where: { chat: { customerId: user.id } },
      select: fields, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 100,
    });
    return jsonOk({ messages: messages.reverse(), delayed }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireCustomer();
    await assertCsrf(request, user);
    const parsed = z.object({ message: z.string().trim().min(1).max(1500) }).strict().safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError("Enter a message of up to 1,500 characters.");
    const { message } = parsed.data;
    const config = await chatConfig();
    if (!config) return jsonError("Chat is currently unavailable", 503);
    if (!(await rateLimit("wa-send:" + user.id, 10, 60)).allowed) return jsonError("Please wait a minute before sending more messages.", 429);
    const chat = await prisma.dashboardChat.upsert({
      where: { customerId: user.id }, update: {},
      create: { customerId: user.id, replyCode: randomBytes(5).toString("hex").toUpperCase() },
    });
    try {
      await sendTeamMessage(config.token, config.to, chat.replyCode, message);
    } catch {
      return jsonError("WhatsApp could not confirm sending. Check before trying again.", 502);
    }
    const saved = await prisma.dashboardChatMessage.create({ data: { chatId: chat.id, body: message }, select: fields });
    return jsonOk({ message: saved });
  } catch (error) {
    return handleRouteError(error);
  }
}
